
import {
    startCloud,
    saveCloud,
    cloudStatus
} from "./cloud.js";

"use strict";

const $ = id => document.getElementById(id);
const page = $("page");
const sheet = $("sheet");


// ========================================
// LOCAL DATABASE
// ========================================

let data = {
    customers: [],
    records: {},
    settings: {
        price: 60,
        defaultShift: "both"
    }
};

function save() {

    saveCloud(data);

}

function escape(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]
    );
}


// ========================================
// DATE AND NUMBER UTILITIES
// ========================================

function dateKey(date) {
    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")
    ].join("-");
}

function fromKey(value) {
    const [year, month, day] = value.split("-").map(Number);

    return new Date(year, month - 1, day, 12);
}

function addDays(value, days) {
    const date = fromKey(value);

    date.setDate(date.getDate() + days);

    return dateKey(date);
}

const today = dateKey(new Date());

const formatted = (value, year = false) =>
    new Intl.DateTimeFormat("hi-IN", {
        day: "numeric",
        month: "long",
        ...(year ? { year: "numeric" } : {})
    }).format(fromKey(value));

const qty = ml =>
    ml >= 1000 ? ml / 1000 + " L" : ml + " ml";

const money = value =>
    "₹" + new Intl.NumberFormat("en-IN", {
        maximumFractionDigits: 2
    }).format(value);

const titleShift = shift =>
    shift === "morning" ? "सुबह" : "शाम";

let shift = sessionStorage.getItem("diary-shift") === "evening"
    ? "evening"
    : "morning";

let day = today;

const params = new URLSearchParams(location.search);


// ========================================
// PAPER GRAIN
// ========================================

function grain() {
    const canvas = document.createElement("canvas");

    canvas.width = canvas.height = 320;

    const ctx = canvas.getContext("2d");

    if (!ctx) return;

    const image = ctx.createImageData(320, 320);

    let seed = 13451081;

    const random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;

        return seed / 4294967296;
    };

    for (let i = 0; i < image.data.length; i += 4) {

        const value =
            (random() + random() + random() - 1.5) * 5.4;

        image.data[i] = 238 + value;
        image.data[i + 1] = 232 + value;
        image.data[i + 2] = 223 + value;
        image.data[i + 3] = 255;

    }

    ctx.putImageData(image, 0, 0);

    document.documentElement.style.setProperty(
        "--grain",
        'url("' + canvas.toDataURL() + '")'
    );
}

grain();


// ========================================
// SHARED POPUP AND HEADER
// ========================================

function openSheet(title, content) {

    sheet.innerHTML = `

        <div class="grip"></div>

        <div class="sheet-head">

            <h2>${escape(title)}</h2>

            <button class="icon"
                    id="closeSheet"
                    aria-label="बंद करें">
                ×
            </button>

        </div>

        ${content}

    `;

    $("closeSheet").onclick = () => sheet.close();

    if (!sheet.open) {
        sheet.showModal();
    }

}

function header(label, action = "") {

    return `

        <header>

            <a href="home.html"
               class="icon"
               aria-label="वापस जाएँ">←</a>

            <h1 class="page-title">${escape(label)}</h1>

            ${action || '<span class="icon"></span>'}

        </header>

    `;

}


// ========================================
// 30-DAY BILLING CYCLE
// ========================================

function cycleFor(anchor, date) {

    const ordinal = value => Date.UTC(

        Number(value.slice(0, 4)),
        Number(value.slice(5, 7)) - 1,
        Number(value.slice(8, 10))

    ) / 86400000;

    const periods = Math.floor(

        (ordinal(date) - ordinal(anchor)) / 30

    );

    const start = addDays(anchor, periods * 30);

    return {
        start,
        end: addDays(start, 29)
    };

}


// ========================================
// DELIVERY RECORDS
// ========================================

function key(id, shift, date) {

    return id + "|" + shift + "|" + date;

}

function getRecord(customer, shift, date, write = false) {

    const recordKey = key(customer.id, shift, date);

    const profile = customer.shifts[shift];

    if (data.records[recordKey]) {

        return data.records[recordKey];

    }

    const record = {

        id: customer.id,

        shift,

        date,

        ml: profile.ml,

        expected: profile.ml,

        rate: profile.rate,

        status: "pending",

        cycleStart: cycleFor(profile.anchor, date).start

    };

    if (write) {

        data.records[recordKey] = record;

    }

    return record;

}

function activeCustomers(shift, date) {

    return data.customers.filter(customer =>

        customer.shifts[shift]?.enabled &&

        date >= customer.shifts[shift].anchor

    );

}


// ========================================
// HOMEPAGE
// ========================================

function home() {

    const customers = activeCustomers(shift, day);

    const records = customers.map(
        customer => getRecord(customer, shift, day)
    );

    const delivered = records.filter(
        record => record.status === "delivered"
    );

    const totalMilk = delivered.reduce(
        (sum, record) => sum + record.ml,
        0
    );

    const progress = customers.length

        ? delivered.length / customers.length * 100

        : 0;

    page.innerHTML = `

        <header>

            <h1>दूध डायरी</h1>

            <a href="settings.html"
               class="icon"
               aria-label="सेटिंग्स">

                <span class="gear"></span>

            </a>

        </header>

        <div class="summary">

            <div>

                <div class="label">दूध दिया गया</div>

                <div class="value">${totalMilk / 1000} L</div>

            </div>

            <div>

                <div class="label">ग्राहक</div>

                <div class="value">
                    ${delivered.length}/${customers.length}
                </div>

            </div>

        </div>

        <div class="progress">

            <div style="width:${progress}%"></div>

        </div>

        <div class="datebar">

            <span>${formatted(day, true)}</span>

            <div class="date-nav">

                <button id="prev"
                        aria-label="पिछला दिन">‹</button>

                <button id="today"
                    class="${day === today ? "current" : ""}"
                    aria-label="आज">▦</button>

                <button id="next"
                        aria-label="अगला दिन">›</button>

            </div>

        </div>

        <h2 class="section">ग्राहक</h2>

        <div class="list" id="list"></div>

        <div class="shiftbar">

            <button id="morning"
                class="action ${shift === "morning" ? "active" : ""}">

                सुबह

            </button>

            <button id="evening"
                class="action ${shift === "evening" ? "active" : ""}">

                शाम

            </button>

        </div>

    `;

    for (const customer of customers) {

        const record = getRecord(customer, shift, day);

        const row = document.createElement("div");

        row.className = "customer-row";

        const statusClass = record.status === "delivered"

            ? "done"

            : record.status === "skipped"

                ? "skipped"

                : "";

        row.innerHTML = `

            <button class="customer-name">
                ${escape(customer.name)}
            </button>

            <span class="qty">
                ${qty(record.ml)}
            </span>

            <button class="tick ${statusClass}"
                    aria-label="दूध की स्थिति">

                <span>
                    ${record.status === "skipped" ? "−" : "✓"}
                </span>

            </button>

        `;

        row.firstElementChild.onclick = () => {

            deliverySheet(customer);

        };

        row.lastElementChild.onclick = () => {

            const record = getRecord(customer, shift, day, true);

            record.status = record.status === "delivered"

                ? "pending"

                : record.ml === 0

                    ? "skipped"

                    : "delivered";

            save();

            home();

        };

        $("list").append(row);

    }

    const add = document.createElement("button");

    add.className = "add";

    add.innerHTML = `
        <span>नया जोड़ें</span>
        <span>＋</span>
    `;

    add.onclick = () => customerForm();

    $("list").append(add);

    $("prev").onclick = () => {

        day = addDays(day, -1);

        home();

    };

    $("next").onclick = () => {

        if (day < today) {

            day = addDays(day, 1);

            home();

        }

    };

    $("today").onclick = () => {

        day = today;

        home();

    };

    for (const selected of ["morning", "evening"]) {

        $(selected).onclick = () => {

            shift = selected;

            sessionStorage.setItem("diary-shift", selected);

            home();

        };

    }

}


// ========================================
// CUSTOMER DELIVERY POPUP
// ========================================

function deliverySheet(customer) {

    const record = getRecord(customer, shift, day);

    openSheet(customer.name, `

        <div class="quantity">

            <output id="quantity">${qty(record.ml)}</output>

            <button id="minus">−</button>

            <button id="plus">+</button>

        </div>

        <div class="actions">

            <a class="action"
               href="customer.html?id=${encodeURIComponent(customer.id)}&shift=${shift}">

                विवरण

            </a>

            <button class="action primary" id="confirm">

                ${record.ml === 0 ? "नहीं लिया" : "दूध दिया"}

            </button>

        </div>

    `);

    function adjust(amount) {

        const record = getRecord(customer, shift, day, true);

        record.ml = Math.max(0, record.ml + amount);

        if (record.status !== "pending") {

            record.status = record.ml === 0

                ? "skipped"

                : "delivered";

        }

        save();

        $("quantity").textContent = qty(record.ml);

        $("confirm").textContent = record.ml === 0

            ? "नहीं लिया"

            : "दूध दिया";

        home();

    }

    $("minus").onclick = () => adjust(-250);

    $("plus").onclick = () => adjust(250);

    $("confirm").onclick = () => {

        const record = getRecord(customer, shift, day, true);

        record.status = record.ml === 0

            ? "skipped"

            : "delivered";

        save();

        sheet.close();

        home();

    };

}


// ========================================
// CUSTOMER FORM FIELDS
// ========================================

function fields(shift, profile) {

    return `

        <fieldset id="${shift}Fields">

            <legend>${titleShift(shift)} का विवरण</legend>

            <div class="grid2">

                <div>

                    <label for="${shift}Ml">दूध (ml)</label>

                    <input type="number"
                           id="${shift}Ml"
                           min="250"
                           step="250"
                           value="${profile?.ml || 1000}"
                           required>

                </div>

                <div>

                    <label for="${shift}Rate">भाव (₹/लीटर)</label>

                    <input type="number"
                           id="${shift}Rate"
                           min="0"
                           step=".01"
                           value="${profile?.rate ?? ""}"
                           required>

                </div>

            </div>

            <label for="${shift}Start">

                बिल शुरू होने की तारीख

            </label>

            <input type="date"
                   id="${shift}Start"
                   value="${profile?.anchor || today}"
                   required>

            <p class="note" id="${shift}End"></p>

        </fieldset>

    `;

}


// ========================================
// ADD AND EDIT CUSTOMER
// ========================================

function customerForm(customer = null) {

    const defaultMorning = shift === "morning";

    const defaultEvening = shift === "evening";

    openSheet(

        customer ? "ग्राहक विवरण बदलें" : "नया ग्राहक",

        `<form id="customerForm">

            <label for="name">ग्राहक का नाम</label>

            <input id="name"
                   required
                   maxlength="80"
                   value="${escape(customer?.name || "")}">

            <div class="checks">

                ${["morning", "evening"].map(selected => {

                    const checked = customer

                        ? customer.shifts[selected]?.enabled

                        : selected === "morning"

                            ? defaultMorning

                            : defaultEvening;

                    return `

                        <label>

                            <input type="checkbox"
                                id="${selected}Enabled"
                                ${checked ? "checked" : ""}>

                            ${titleShift(selected)}

                        </label>

                    `;

                }).join("")}

            </div>

            ${fields("morning", customer?.shifts.morning)}

            ${fields("evening", customer?.shifts.evening)}

            <button type="submit"
                    class="action primary full">

                सहेजें

            </button>

        </form>`

    );

    for (const selected of ["morning", "evening"]) {

        const checkbox = $(selected + "Enabled");

        const fieldset = $(selected + "Fields");

        const start = $(selected + "Start");

        function sync() {

            fieldset.hidden = !checkbox.checked;

            fieldset.disabled = !checkbox.checked;

            $(selected + "End").textContent = start.value

                ? "बिल खत्म: " +
                  formatted(addDays(start.value, 29), true)

                : "";

        }

        checkbox.onchange = sync;

        start.oninput = sync;

        sync();

    }

    $("customerForm").onsubmit = event => {

        event.preventDefault();

        if (

            !$("morningEnabled").checked &&

            !$("eveningEnabled").checked

        ) {

            alert("कम से कम एक समय चुनें।");

            return;

        }

        const name = $("name").value.trim();

        if (!name) return;

        const current = customer || {

            id: crypto.randomUUID(),

            shifts: {}

        };

        current.name = name;

        for (const selected of ["morning", "evening"]) {

            if ($(selected + "Enabled").checked) {

                current.shifts[selected] = {

                    enabled: true,

                    ml: Number($(selected + "Ml").value),

                    rate: Number($(selected + "Rate").value),

                    anchor: $(selected + "Start").value

                };

            } else if (current.shifts[selected]) {

                current.shifts[selected].enabled = false;

            }

        }

        if (!customer) {

            data.customers.push(current);

        }

        save();

        sheet.close();

        // Redirect if the customer changes their timing.

        if (document.body.dataset.page === "customer") {

            const currentShift = params.get("shift") === "evening"

                ? "evening"

                : "morning";

            if (!current.shifts[currentShift]?.enabled) {

                const otherShift = ["morning", "evening"].find(

                    selected => current.shifts[selected]?.enabled

                );

                location.href = otherShift

                    ? "customer.html?id=" +
                      encodeURIComponent(current.id) +
                      "&shift=" + otherShift

                    : "home.html";

                return;

            }

        }

        render();

    };

}


// ========================================
// CUSTOMER VIVRAN PAGE
// ========================================

function profile() {

    const customer = data.customers.find(

        item => item.id === params.get("id")

    );

    const selected = params.get("shift") === "evening"

        ? "evening"

        : "morning";

    const profile = customer?.shifts[selected];

    if (!customer || !profile) {

        page.innerHTML = header("ग्राहक विवरण") + `

            <p class="note">
                कोई ग्राहक नहीं चुना गया।
            </p>

            <a href="home.html" class="action primary">

                मुख्य पृष्ठ पर जाएँ

            </a>

        `;

        return;

    }

    const cycle = cycleFor(

        profile.anchor,

        today < profile.anchor
            ? profile.anchor
            : today

    );

    const records = Object.values(data.records).filter(

        record =>

            record.id === customer.id &&

            record.shift === selected &&

            record.date >= cycle.start &&

            record.date <= cycle.end &&

            record.date <= today

    );

    const groups = {

        regular: [],

        skipped: [],

        adjusted: []

    };

        // COUNT PAST DAYS WITHOUT MILK DELIVERY

    const markedDates = new Set([
        ...groups.regular,
        ...groups.skipped,
        ...groups.adjusted
    ].map(record => record.date));

    for (
        let date = cycle.start;
        date <= cycle.end && date < today;
        date = addDays(date, 1)
    ) {

        if (
            date >= profile.anchor &&
            !markedDates.has(date)
        ) {

            groups.skipped.push({

                id: customer.id,
                shift: selected,
                date: date,
                ml: 0,
                expected: profile.ml,
                rate: profile.rate,
                status: "skipped",
                cycleStart: cycle.start

            });

        }

    }
    
    for (const record of records) {

        if (record.status === "skipped") {

            groups.skipped.push(record);

        } else if (record.status === "delivered") {

            const group = record.ml === record.expected

                ? "regular"

                : "adjusted";

            groups[group].push(record);

        }

    }

    const delivered = records.filter(

        record => record.status === "delivered"

    );

    const totalMilk = delivered.reduce(

        (sum, record) => sum + record.ml,

        0

    );

    const bill = delivered.reduce(

        (sum, record) => sum + record.ml * record.rate / 1000,

        0

    );

    page.innerHTML = header(

        "ग्राहक विवरण",

        '<button class="icon" id="edit" aria-label="बदलें">✎</button>'

    ) + `

        <section class="profile">

            <h2>${escape(customer.name)}</h2>

            <div>

                ${titleShift(selected)} · रोज़ ${qty(profile.ml)}

            </div>

        </section>

        <section class="cycle">

            <p class="cycle-date">

                ${formatted(cycle.start)}
                –
                ${formatted(cycle.end, true)}

            </p>

            <div class="summary3">

                <div class="stat">

                    <div class="label">कुल दूध</div>

                    <div class="value">${qty(totalMilk)}</div>

                </div>

                <div class="stat">

                    <div class="label">भाव</div>

                    <button class="value" id="price">

                        ${money(profile.rate)}/L

                    </button>

                </div>

                <div class="stat">

                    <div class="label">बिल</div>

                    <div class="value">${money(bill)}</div>

                </div>

            </div>

        </section>

        <section class="records">

            <div class="card" id="groups"></div>

        </section>

        <button class="line" id="bills">

            <span>▦ पिछले बिल</span>

            <span>›</span>

        </button>

    `;

    const categories = [

        ["regular", "दूध दिया"],

        ["skipped", "नहीं लिया"],

        ["adjusted", "कम / ज़्यादा लिया"]

    ];

    for (const [name, label] of categories) {

        const details = document.createElement("details");

        const dates = groups[name].sort(

            (a, b) => b.date.localeCompare(a.date)

        );

        details.innerHTML = `

            <summary>

                ${label}

                <span class="count">

                    ${dates.length} दिन

                </span>

            </summary>

            ${dates.length

                ? dates.map(record => `

                    <div class="entry">

                        <span>${formatted(record.date)}</span>

                        <span>

                            ${qty(

                                record.status === "skipped"

                                    ? 0 : record.ml

                            )}

                        </span>

                        <span>

                            ${money(

                                record.status === "skipped"

                                    ? 0

                                    : record.ml * record.rate / 1000

                            )}

                        </span>

                    </div>

                `).join("")

                : '<p class="note">कोई रिकॉर्ड नहीं</p>'

            }

        `;

        $("groups").append(details);

    }


    // EDIT CUSTOMER AND CHANGE TIMING

    $("edit").onclick = () => customerForm(customer);


    // REMOVE CUSTOMER PROFILE

    const removeButton = document.createElement("button");

    removeButton.className = "line";

    removeButton.style.color = "#9B4545";

    removeButton.style.marginTop = "10px";

    removeButton.textContent = "प्रोफ़ाइल हटाएँ";

    page.appendChild(removeButton);

    removeButton.onclick = () => {

        openSheet("प्रोफ़ाइल हटाएँ", `

            <p class="note">

                ${escape(customer.name)} का

                ${titleShift(selected)} वाला प्रोफ़ाइल हटाएँ?

                पुराना हिसाब सुरक्षित रहेगा।

            </p>

            <div class="actions">

                <button class="action" id="cancelDelete">

                    रद्द करें

                </button>

                <button class="action primary" id="confirmDelete">

                    हटाएँ

                </button>

            </div>

        `);

        $("cancelDelete").onclick = () => sheet.close();

        $("confirmDelete").onclick = () => {

            customer.shifts[selected].enabled = false;

            save();

            sheet.close();

            location.href = "home.html";

        };

    };


    // EDIT MILK PRICE

    $("price").onclick = () => {

        openSheet("दूध का भाव", `

            <form id="priceForm">

                <label>नया भाव (₹/लीटर)</label>

                <input id="newPrice"
                       type="number"
                       min="0"
                       step=".01"
                       value="${profile.rate}"
                       required>

                <p class="note">

                    पुराने रिकॉर्ड का भाव नहीं बदलेगा।

                </p>

                <button class="action primary full">

                    सहेजें

                </button>

            </form>

        `);

        $("priceForm").onsubmit = event => {

            event.preventDefault();

            profile.rate = Number($("newPrice").value);

            save();

            sheet.close();

            render();

        };

    };


    // PREVIOUS BILLS

    $("bills").onclick = () => {

        const old = Object.values(data.records).filter(

            record =>

                record.id === customer.id &&

                record.shift === selected &&

                record.status === "delivered" &&

                record.cycleStart < cycle.start

        );

        const bills = {};

        for (const record of old) {

            bills[record.cycleStart] ??= {

                ml: 0,

                amount: 0

            };

            bills[record.cycleStart].ml += record.ml;

            bills[record.cycleStart].amount +=

                record.ml * record.rate / 1000;

        }

        const html = Object.entries(bills)

            .sort((a, b) => b[0].localeCompare(a[0]))

            .map(([start, bill]) => `

                <div class="line">

                    <span>

                        ${formatted(start)}
                        –
                        ${formatted(addDays(start, 29))}
                        · ${qty(bill.ml)}

                    </span>

                    <strong>${money(bill.amount)}</strong>

                </div>

            `).join("");

        openSheet(

            "पिछले बिल",

            html || '<p class="note">कोई पिछला बिल नहीं है।</p>'

        );

    };

}


// ========================================
// SETTINGS PAGE
// ========================================

function settings() {

    page.innerHTML = header("सेटिंग्स") + `

        <section class="setting-section">

            <div class="card">

                <a class="line"
                   href="login.html?from=settings">

                    आपका खाता <span>›</span>

                </a>

                <button class="line" id="all">

                    सभी ग्राहक <span>›</span>

                </button>

            </div>

        </section>

        <section class="setting-section">

            <div class="label">डेटा एवं बैकअप</div>

            <div class="card">

                <button class="line" id="backup">

                    बैकअप की स्थिति <span>›</span>

                </button>

                <button class="line" id="export">

                    रिकॉर्ड डाउनलोड करें <span>›</span>

                </button>

                <button class="line" id="old">

                    पुराने रिकॉर्ड <span>›</span>

                </button>

            </div>

        </section>

    `;


    // ALL CUSTOMERS - CLICKABLE PROFILES

    $("all").onclick = () => {

        const html = data.customers.flatMap(customer =>

            ["morning", "evening"]

                .filter(selected =>

                    customer.shifts[selected]?.enabled

                )

                .map(selected => `

                    <a class="line"
                       href="customer.html?id=${encodeURIComponent(customer.id)}&shift=${selected}">

                        <strong>${escape(customer.name)}</strong>

                        <span>${titleShift(selected)} ›</span>

                    </a>

                `)

        ).join("");

        openSheet(

            "सभी ग्राहक",

            html || '<p class="note">कोई ग्राहक नहीं है।</p>'

        );

    };


    // BACKUP STATUS
$("backup").onclick = () => {

    openSheet(
        "बैकअप की स्थिति",
        `
        <p class="note" id="cloudStatus"></p>

        <p class="note">
            ऑनलाइन सिंक की स्थिति ऊपर दिखाई गई है।
        </p>
        `
    );

    $("cloudStatus").textContent = cloudStatus();

};


    // OLD RECORDS

    $("old").onclick = () => openSheet(

        "पुराने रिकॉर्ड",

        `<p class="note">

            90 दिन की रिकॉर्ड नीति सर्वर जुड़ने के बाद लागू होगी।

            अभी कोई रिकॉर्ड स्वतः नहीं मिटता।

        </p>`

    );


    // EXPORT RECORDS

    $("export").onclick = () => {

        const url = URL.createObjectURL(

            new Blob(

                [JSON.stringify(data, null, 2)],

                { type: "application/json" }

            )

        );

        const link = document.createElement("a");

        link.href = url;

        link.download = "doodh-diary-records.json";

        link.click();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

    };

}


// ========================================
// LOGIN AND REGISTRATION PAGE
// ========================================

function login(mode = "login") {

    const signup = mode === "register";

    const reset = mode === "reset";

    page.innerHTML = `

        <header>

            <a href="settings.html"
               class="icon"
               aria-label="वापस जाएँ">←</a>

            <h1 class="page-title">आपका खाता</h1>

            <span class="icon"></span>

        </header>

        <section class="login">

            <h1>दूध डायरी</h1>

            <h2>${

                signup

                    ? "नया खाता बनाएँ"

                    : reset

                        ? "पासवर्ड रीसेट करें"

                        : "लॉग इन करें"

            }</h2>

            <form id="authForm">

                ${signup

                    ? '<label>आपका नाम</label><input required autocomplete="name">'

                    : ""

                }

                <label>ईमेल</label>

                <input type="email"
                       required
                       autocomplete="email">

                ${reset ? "" : `

                    <label>पासवर्ड</label>

                    <input type="password"
                           required
                           minlength="6"
                           autocomplete="${signup ? "new-password" : "current-password"}">

                `}

                ${signup ? `

                    <label>पासवर्ड दोबारा लिखें</label>

                    <input type="password"
                           required
                           minlength="6">

                    <label>

                        <input type="checkbox" required>

                        मैं गोपनीयता नीति और उपयोग की शर्तों से सहमत हूँ।

                    </label>

                ` : ""}

                <button class="action primary full">

                    ${signup

                        ? "खाता बनाएँ"

                        : reset

                            ? "रीसेट लिंक भेजें"

                            : "लॉग इन करें"}

                </button>

            </form>

            <p class="note" id="authMessage"></p>

            <button class="line" id="switchAuth">

                ${signup || reset

                    ? "लॉग इन करें"

                    : "नया खाता बनाएँ"}

                ›

            </button>

            ${!signup && !reset

                ? '<button class="line" id="reset">पासवर्ड भूल गए? ›</button>'

                : ""

            }

            <a href="home.html" class="line">

                स्थानीय परीक्षण पर वापस जाएँ ›

            </a>

        </section>

    `;

    $("authForm").onsubmit = event => {

        event.preventDefault();

        $("authMessage").textContent =

            "ईमेल लॉग इन अभी सर्वर से जुड़ा नहीं है। कोई पासवर्ड सहेजा नहीं गया है।";

    };

    $("switchAuth").onclick = () => {

        login(signup || reset ? "login" : "register");

    };

    if ($("reset")) {

        $("reset").onclick = () => login("reset");

    }

}


// ========================================
// ADMIN DASHBOARD
// ========================================

function admin() {

    page.innerHTML = header("प्रशासन") + `

        <div class="setting-section grid2">

            ${[

                "कुल खाते",

                "सक्रिय खाते",

                "कुल ग्राहक",

                "बैकअप समस्या"

            ].map(title => `

                <div class="card" style="padding:15px">

                    <div class="label">${title}</div>

                    <div class="value">—</div>

                </div>

            `).join("")}

        </div>

        <section class="setting-section">

            <h2>पंजीकृत खाते</h2>

            <p class="note">

                प्रशासक प्रमाणीकरण और सर्वर जुड़ने के बाद

                अधिकृत खाते यहाँ दिखेंगे।

            </p>

        </section>

    `;

}


// ========================================
// PAGE ROUTING
// ========================================

function render() {

    switch (document.body.dataset.page) {

        case "customer":

            profile();

            break;

        case "settings":

            settings();

            break;

        case "login":

            login();

            break;

        case "admin":

            admin();

            break;

        default:

            home();

    }

}

startCloud(newData => {

    data = newData;

    render();

});

