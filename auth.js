import {
    auth,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    sendEmailVerification,
    sendPasswordResetEmail,
    onAuthStateChanged,
    signOut,
    updateProfile,
    reload,
    getIdToken
} from "./firebase.js";

import {
    setPersistence,
    browserSessionPersistence
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

const page = document.getElementById("page");

const $ = id => document.getElementById(id);

auth.languageCode = "hi";

let busy = false;

// PAPER TEXTURE

function grain() {

    const canvas = document.createElement("canvas");

    canvas.width = canvas.height = 320;

    const ctx = canvas.getContext("2d");

    if (!ctx) return;

    const image = ctx.createImageData(320, 320);

    let seed = 13451081;

    const random = () =>
        ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0)
        / 4294967296);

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
        `url("${canvas.toDataURL()}")`
    );
}

grain();

// HEADER

function header() {

    return `
        <header>

            <a href="settings.html"
               class="icon"
               aria-label="वापस जाएँ">←</a>

            <h1 class="page-title">आपका खाता</h1>

            <span class="icon"></span>

        </header>
    `;
}

// MESSAGE

function message(text, error = false) {

    const element = $("authMessage");

    if (!element) return;

    element.textContent = text;

    element.style.color = error
        ? "#9B4545"
        : "#42634A";
}

// ERROR MESSAGES

function errorMessage(error) {

    const messages = {

        "auth/invalid-email":
            "सही ईमेल पता लिखें।",

        "auth/invalid-credential":
            "ईमेल या पासवर्ड गलत है।",

        "auth/email-already-in-use":
            "इस ईमेल से खाता नहीं बनाया जा सका। लॉग इन करके देखें।",

        "auth/weak-password":
            "मजबूत पासवर्ड चुनें।",

        "auth/network-request-failed":
            "इंटरनेट कनेक्शन जाँचें।",

        "auth/too-many-requests":
            "कुछ देर बाद दोबारा कोशिश करें।",

        "auth/user-disabled":
            "यह खाता बंद कर दिया गया है।"

    };

    return messages[error.code] ||
        "कुछ समस्या हुई। दोबारा कोशिश करें।";
}

// LOGIN / REGISTRATION / PASSWORD RESET

function showLogin(mode = "login") {

    const register = mode === "register";

    const reset = mode === "reset";

    page.innerHTML = header() + `

        <section class="login">

            <h1>दूध डायरी</h1>

            <h2>
                ${register
                    ? "नया खाता बनाएँ"
                    : reset
                    ? "पासवर्ड बदलें"
                    : "लॉग इन करें"}
            </h2>

            <form id="authForm">

                ${register ? `
                    <label for="name">आपका नाम</label>

                    <input
                        id="name"
                        type="text"
                        autocomplete="name"
                        maxlength="80"
                        required>
                ` : ""}

                <label for="email">ईमेल</label>

                <input
                    id="email"
                    type="email"
                    autocomplete="email"
                    required>

                ${!reset ? `

                    <label for="password">पासवर्ड</label>

                    <input
                        id="password"
                        type="password"
                        minlength="6"
                        autocomplete="${register
                            ? "new-password"
                            : "current-password"}"
                        required>

                ` : ""}

                ${register ? `

                    <label for="confirmPassword">
                        पासवर्ड दोबारा लिखें
                    </label>

                    <input
                        id="confirmPassword"
                        type="password"
                        autocomplete="new-password"
                        minlength="6"
                        required>

                ` : ""}

                <button
                    id="submitButton"
                    class="action primary full"
                    type="submit">

                    ${register
                        ? "खाता बनाएँ"
                        : reset
                        ? "रीसेट लिंक भेजें"
                        : "लॉग इन करें"}

                </button>

            </form>

            <p class="note" id="authMessage" role="status"></p>

            <button class="line" id="switchMode">

                ${register || reset
                    ? "लॉग इन करें"
                    : "नया खाता बनाएँ"}

                <span>›</span>

            </button>

            ${!register && !reset ? `

                <button class="line" id="forgotPassword">
                    पासवर्ड भूल गए?
                    <span>›</span>
                </button>

            ` : ""}

        </section>
    `;

    $("switchMode").onclick = () => {

        if (busy) return;

        showLogin(
            register || reset ? "login" : "register"
        );
    };

    if ($("forgotPassword")) {

        $("forgotPassword").onclick = () => {

            if (!busy) showLogin("reset");

        };
    }

    $("authForm").onsubmit = async event => {

        event.preventDefault();

        if (busy) return;

        const email = $("email").value.trim();

        const password = $("password")?.value;

        const name = $("name")?.value.trim();

        if (register) {

            if (!name) {

                message("अपना नाम लिखें।", true);

                return;
            }

            if (password !== $("confirmPassword").value) {

                message("दोनों पासवर्ड एक जैसे नहीं हैं।", true);

                return;
            }
        }

        busy = true;

        const button = $("submitButton");

        button.disabled = true;

        message("कृपया प्रतीक्षा करें...");

        try {

            if (reset) {

                await sendPasswordResetEmail(auth, email);

                message(
                    "यदि इस ईमेल से खाता जुड़ा है, तो रीसेट लिंक भेज दिया जाएगा।"
                );

            } else if (register) {

                const result =
                    await createUserWithEmailAndPassword(
                        auth,
                        email,
                        password
                    );

                await updateProfile(result.user, {
                    displayName: name
                });

                try {

                    await sendEmailVerification(result.user);

                    showVerification(result.user);

                    message("ईमेल सत्यापन लिंक भेज दिया गया है।");

                } catch (error) {

                    showVerification(result.user);

                    message(
                        "ईमेल लिंक दोबारा भेजने का विकल्प चुनें।",
                        true
                    );

                }

            } else {

                const result =
                    await signInWithEmailAndPassword(
                        auth,
                        email,
                        password
                    );

                await showAccountState(result.user);

            }

        } catch (error) {

            if (auth.currentUser) {

                await showAccountState(auth.currentUser);

            }

            message(errorMessage(error), true);

        } finally {

            busy = false;

            button.disabled = false;
        }
    };
}

// EMAIL VERIFICATION

function showVerification(user) {

    page.innerHTML = header() + `

        <section class="login">

            <h1>दूध डायरी</h1>

            <h2>ईमेल सत्यापन</h2>

            <p class="note" id="verificationEmail"></p>

            <p>
                अपने ईमेल पर भेजे गए लिंक को खोलकर
                अपना ईमेल सत्यापित करें।
            </p>

            <button
                class="action primary full"
                id="verifyButton">

                मैंने ईमेल सत्यापित कर लिया है

            </button>

            <button class="line" id="resend">

                ईमेल दोबारा भेजें

                <span>›</span>

            </button>

            <button class="line" id="logout">

                लॉग आउट करें

                <span>›</span>

            </button>

            <p class="note" id="authMessage" role="status"></p>

        </section>
    `;

    $("verificationEmail").textContent = user.email;

    $("verifyButton").onclick = async () => {

        if (busy) return;

        busy = true;

        try {

            await reload(user);

            if (user.emailVerified) {

                await getIdToken(user, true);

                showAccount(user);

            } else {

                message(
                    "ईमेल अभी सत्यापित नहीं हुआ है।",
                    true
                );
            }

        } catch (error) {

            message(errorMessage(error), true);

        } finally {

            busy = false;

        }
    };

    $("resend").onclick = async () => {

        if (busy) return;

        busy = true;

        try {

            await sendEmailVerification(user);

            message("सत्यापन लिंक भेज दिया गया है।");

        } catch (error) {

            message(errorMessage(error), true);

        } finally {

            busy = false;

        }
    };

    $("logout").onclick = logout;
}

// ACCOUNT PAGE

function showAccount(user) {

        const params = new URLSearchParams(window.location.search);

    if (params.get("from") !== "settings") {
        window.location.replace("index.html");
        return;
    }
    page.innerHTML = header() + `

        <section class="profile">

            <h2 id="accountName"></h2>

            <p id="accountEmail"></p>

            <p class="note">✓ ईमेल सत्यापित है</p>

        </section>

        <section class="setting-section">

            <div class="card">

                <div class="line">

                    खाते की स्थिति

                    <strong>सक्रिय</strong>

                </div>

                <button class="line" id="logout">

                    लॉग आउट करें

                    <span>›</span>

                </button>

            </div>

            <p class="note" id="authMessage" role="status"></p>

        </section>
    `;

    $("accountName").textContent =
        user.displayName || "आपका खाता";

    $("accountEmail").textContent = user.email;

    $("logout").onclick = logout;
}

// LOGOUT

async function logout() {

    if (busy) return;

    busy = true;

    try {

        await signOut(auth);

        showLogin();

    } catch (error) {

        message(errorMessage(error), true);

    } finally {

        busy = false;

    }
}

// ACCOUNT STATE

async function showAccountState(user) {

    if (!user) {

        showLogin();

        return;

    }

    if (!user.emailVerified) {

        showVerification(user);

        return;

    }

    showAccount(user);
}

// START AUTHENTICATION

try {

    await setPersistence(
        auth,
        browserSessionPersistence
    );

    onAuthStateChanged(auth, user => {

        if (!busy) {

            showAccountState(user);

        }

    });

} catch (error) {

    showLogin();

    message(errorMessage(error), true);
}