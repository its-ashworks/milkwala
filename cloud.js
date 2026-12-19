import {
    auth,
    connectDatabase,
    collection,
    doc,
    getDoc,
    setDoc,
    onSnapshot,
    serverTimestamp,
    writeBatch
} from "./firebase.js";

let db;
let uid;
let trusted = false;

let ready = false;
let failed = false;

let updatePage;
let currentData;

const snapshots = {
    customers: null,
    records: null
};

const pending = {
    customers: new Map(),
    records: new Map()
};

let baseline = {
    customers: [],
    records: {}
};

const copy = data => JSON.parse(JSON.stringify(data));

function stable(value) {

    if (value === null || typeof value !== "object") {
        return JSON.stringify(value);
    }

    if (Array.isArray(value)) {
        return "[" + value.map(stable).join(",") + "]";
    }

    return "{" + Object.keys(value).sort().map(key =>
        JSON.stringify(key) + ":" + stable(value[key])
    ).join(",") + "}";

}

// TRUSTED DEVICE

function trustedDevice() {

    const key = "diary-trusted-" + uid;

    try {

        if (localStorage.getItem(key) === "yes") {
            return true;
        }

        if (sessionStorage.getItem(key) === "no") {
            return false;
        }

        const result = confirm(
            "क्या यह आपका निजी मोबाइल या कंप्यूटर है?\n\n" +
            "हाँ चुनने पर दूध के रिकॉर्ड ऑफलाइन उपयोग के लिए " +
            "इस डिवाइस में भी सुरक्षित रहेंगे।\n\n" +
            "साझा डिवाइस पर रद्द करें चुनें।"
        );

        if (result) {
            localStorage.setItem(key, "yes");
        } else {
            sessionStorage.setItem(key, "no");
        }

        return result;

    } catch {

        return false;

    }
}

// DATABASE PATH

function userCollection(name) {

    return collection(db, "users", uid, name);

}

// ACCOUNT INFORMATION

async function saveAccount() {

    const user = auth.currentUser;

    if (!user || user.uid !== uid) return;

    const ref = doc(db, "users", uid);

    try {

        const existing = await getDoc(ref);

        const profile = {
            name: user.displayName || "",
            email: user.email || ""
        };

        if (!existing.exists()) {

            await setDoc(ref, {
                ...profile,
                createdAt: serverTimestamp()
            });

        } else {

            const old = existing.data();

            if (
                old.name !== profile.name ||
                old.email !== profile.email
            ) {

                await setDoc(ref, profile, {
                    merge: true
                });

            }

        }

    } catch (error) {

        console.error("Account sync:", error);

    }
}

// SYNC STATUS

export function cloudStatus() {

    if (failed) {

        return "कुछ रिकॉर्ड ऑनलाइन सहेजे नहीं जा सके।";

    }

    if (!ready) {

        return "रिकॉर्ड प्राप्त किए जा रहे हैं...";

    }

    const states = Object.values(snapshots);

    const hasPending =
        pending.customers.size > 0 ||
        pending.records.size > 0 ||
        states.some(s => s?.metadata.hasPendingWrites);

    const fromCache = states.some(
        s => s?.metadata.fromCache
    );

    if (!navigator.onLine) {

        if (hasPending) {

            return trusted
                ? "ऑफलाइन: बदलाव डिवाइस में सहेजे जा रहे हैं।"
                : "ऑफलाइन: बदलाव अभी ऑनलाइन सुरक्षित नहीं हैं।";

        }

        return "ऑफलाइन: इंटरनेट आने पर रिकॉर्ड की जाँच होगी।";

    }

    if (hasPending) {

        return "रिकॉर्ड ऑनलाइन सहेजे जा रहे हैं...";

    }

    if (fromCache) {

        return "सर्वर से संपर्क होने की प्रतीक्षा है।";

    }

    return "✓ वर्तमान रिकॉर्ड Firebase से सिंक हैं।";

}

function refreshStatus() {

    const element =
        document.getElementById("cloudStatus");

    if (element) {

        element.textContent = cloudStatus();

    }

}

window.addEventListener("online", refreshStatus);

window.addEventListener("offline", refreshStatus);

// REMOVE INTERNAL SYNC INFORMATION

function cleanRecord(value) {

    const result = copy(value);

    delete result._operation;

    return result;

}

// RECEIVE RECORDS

function buildData() {

    const result = {
        customers: [],
        records: {},
        settings: {
            price: 60,
            defaultShift: "both"
        }
    };

    for (const type of ["customers", "records"]) {

        const items = new Map();

        snapshots[type].docs.forEach(item => {

            const value = item.data();

            items.set(
                item.id,
                cleanRecord(value)
            );

            const waiting = pending[type].get(item.id);

            if (
                waiting &&
                waiting._operation === value._operation
            ) {

                pending[type].delete(item.id);

            }

        });

        for (const [id, value] of pending[type]) {

            items.set(id, cleanRecord(value));

        }

        if (type === "customers") {

            result.customers =
                Array.from(items.values());

        } else {

            result.records =
                Object.fromEntries(items);

        }

    }

    return result;

}

// UPDATE WEBSITE

function publishData() {

    if (!ready || failed) return;

    if (!snapshots.customers || !snapshots.records) {
        return;
    }

    const next = buildData();

    refreshStatus();

    // Do not interrupt an open customer form.

    if (document.getElementById("sheet")?.open) {

        return;

    }

    if (
        currentData &&
        stable(next) === stable(currentData)
    ) {

        return;

    }

    currentData = next;

    baseline = copy(next);

    updatePage(next);

}

// INITIALIZE FIRESTORE

export function startCloud(callback) {

    const user = auth.currentUser;

    if (!user || !user.emailVerified) {

        window.location.replace("login.html");

        return;

    }

    uid = user.uid;

    updatePage = callback;

    trusted = trustedDevice();

    db = connectDatabase(trusted);

    const page = document.getElementById("page");

    page.innerHTML = `
        <p class="note">
            आपके रिकॉर्ड प्राप्त किए जा रहे हैं...
        </p>
    `;

    const loadedKey = "diary-loaded-" + uid;

    function checkReady() {

        if (!snapshots.customers || !snapshots.records) {

            return;

        }

        const allFromServer =
            !snapshots.customers.metadata.fromCache &&
            !snapshots.records.metadata.fromCache;

        let previouslyLoaded = false;

        try {

            previouslyLoaded =
                localStorage.getItem(loadedKey) === "yes";

        } catch {}

        if (!ready) {

            if (
                !allFromServer &&
                !(trusted && previouslyLoaded && !navigator.onLine)
            ) {

                refreshStatus();

                return;

            }

            ready = true;

        }

        if (allFromServer && trusted) {

            try {

                localStorage.setItem(
                    loadedKey,
                    "yes"
                );

            } catch {}

        }

        publishData();

    }

    for (const type of ["customers", "records"]) {

        onSnapshot(

            userCollection(type),

            {
                includeMetadataChanges: true
            },

            snapshot => {

                snapshots[type] = snapshot;

                checkReady();

                refreshStatus();

            },

            error => {

                failed = true;

                console.error(error);

                if (!ready) {

                    page.innerHTML = `
                        <h2>रिकॉर्ड प्राप्त नहीं हुए</h2>

                        <p class="note">
                            इंटरनेट या खाते की अनुमति जाँचें।
                        </p>

                        <button
                            class="action primary full"
                            id="retryCloud">

                            दोबारा कोशिश करें

                        </button>
                    `;

                    document.getElementById(
                        "retryCloud"
                    ).onclick = () => {

                        window.location.reload();

                    };

                }

                refreshStatus();

            }

        );

    }

    document.getElementById("sheet")?.addEventListener(
        "close",
        publishData
    );

    window.addEventListener("offline", checkReady);

    saveAccount();

}

// SAVE CHANGED DOCUMENTS

export function saveCloud(data) {

    if (!ready || !db) {

        alert("डेटाबेस अभी तैयार नहीं है।");

        return;

    }

    if (auth.currentUser?.uid !== uid) {

        window.location.replace("login.html");

        return;

    }

    if (failed) {

        alert(
            "रिकॉर्ड सिंक में समस्या है। " +
            "पृष्ठ बंद करने से पहले रिकॉर्ड डाउनलोड करें।"
        );

    }

    const batch = writeBatch(db);

    let changes = 0;

    const previousCustomers = new Map(

        baseline.customers.map(
            customer => [customer.id, customer]
        )

    );

    function write(type, id, value) {

        const documentData = {
            ...copy(value),
            _operation: crypto.randomUUID()
        };

        pending[type].set(id, documentData);

        batch.set(

            doc(db, "users", uid, type, id),

            documentData

        );

        changes++;

    }

    for (const customer of data.customers) {

        const old = previousCustomers.get(customer.id);

        if (stable(old) !== stable(customer)) {

            write(
                "customers",
                customer.id,
                customer
            );

        }

    }

    for (const [id, record] of Object.entries(data.records)) {

        const old = baseline.records[id];

        if (stable(old) !== stable(record)) {

            write(
                "records",
                id,
                record
            );

        }

    }

    if (changes === 0) return;

    const savedData = copy(data);

    currentData = data;

    baseline = copy(data);

    refreshStatus();

    // Firebase queues writes while offline.

    batch.commit().catch(error => {

        failed = true;

        console.error("Firestore write:", error);

        refreshStatus();

        const download = confirm(
            "कुछ रिकॉर्ड ऑनलाइन सहेजे नहीं जा सके।\n\n" +
            "क्या आप इन रिकॉर्ड की प्रति डाउनलोड करना चाहते हैं?"
        );

        if (download) {

            const blob = new Blob(

                [JSON.stringify(currentData || savedData, null, 2)],

                { type: "application/json" }

            );

            const url = URL.createObjectURL(blob);

            const link = document.createElement("a");

            link.href = url;

            link.download = "doodh-diary-unsynced.json";

            link.click();

            setTimeout(() => {
                URL.revokeObjectURL(url);
            }, 1000);

        }

    });

}