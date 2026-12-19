const page = document.getElementById("page");

async function protectPage() {

    page.innerHTML = `
        <p class="note">कृपया प्रतीक्षा करें...</p>
    `;

    try {

        const {
            auth,
            onAuthStateChanged
        } = await import("./firebase.js");

        await auth.authStateReady();

        const user = auth.currentUser;

        // Check login and email verification

        if (!user || !user.emailVerified) {

            window.location.replace("login.html");

            return;

        }

        // Identify the logged-in user

        window.diaryUserId = user.uid;

        // Monitor authentication changes

        onAuthStateChanged(auth, currentUser => {

            if (
                !currentUser ||
                !currentUser.emailVerified ||
                currentUser.uid !== user.uid
            ) {

                page.innerHTML = "";

                window.location.replace("login.html");

            }

        });

        // Load the diary

        await import("./script.js?v=2");

    } catch (error) {

        console.error(error);

        page.innerHTML = `
            <h2>कुछ समस्या हुई</h2>

            <p class="note">
                इंटरनेट कनेक्शन जाँचें और दोबारा कोशिश करें।
            </p>

            <button
                class="action primary full"
                id="retry">
                दोबारा कोशिश करें
            </button>
        `;

        document.getElementById("retry").onclick = () => {
            window.location.reload();
        };

    }

}

protectPage();