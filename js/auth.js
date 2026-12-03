// DCG Player Development
// Authenticatie en sessiebeheer

// Inloggen
async function login(email, password) {
    const { data, error } =
        await supabaseClient.auth.signInWithPassword({
            email: email,
            password: password
        });

    if (error) {
        throw error;
    }

    return data;
}

// Uitloggen
async function logout() {
    const { error } =
        await supabaseClient.auth.signOut();

    if (error) {
        throw error;
    }

    window.location.href = 'login.html';
}

// Huidige gebruiker ophalen
async function getCurrentUser() {
    const { data, error } =
        await supabaseClient.auth.getUser();

    if (error) {
        return null;
    }

    return data.user;
}

// Controleren of gebruiker is ingelogd
async function requireAuth() {
    const user = await getCurrentUser();

    if (!user) {
        window.location.replace('login.html');
        return null;
    }

    return user;
}

// Ingelogde gebruiker doorverwijzen
async function redirectIfLoggedIn() {
    const user = await getCurrentUser();

    if (user) {
        window.location.replace('index.html');
    }
}
