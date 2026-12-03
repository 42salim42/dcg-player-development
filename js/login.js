// DCG Player Development
// Loginpagina functionaliteit

document.addEventListener('DOMContentLoaded', async () => {

    const loginForm = document.getElementById('loginForm');
    const loginButton = document.getElementById('loginButton');

    // Inlogformulier verwerken
    loginForm.addEventListener('submit', async (event) => {

        event.preventDefault();

        clearMessage();

        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;

        loginButton.disabled = true;
        loginButton.textContent = 'Bezig met inloggen...';

        try {

            await login(email, password);

            showMessage('Succesvol ingelogd!', 'success');

            window.location.replace('index.html');

        } catch (error) {

            if (error.code === 'invalid_credentials') {

                showMessage(
                    'Onjuist e-mailadres of wachtwoord.',
                    'danger'
                );

            } else {

                showMessage(
                    'Inloggen is niet gelukt. Probeer het opnieuw.',
                    'danger'
                );

            }

            loginButton.disabled = false;
            loginButton.textContent = 'Inloggen';

        }

    });

    // Controleren of gebruiker al is ingelogd
    try {

        const user = await getCurrentUser();

        if (user) {

            window.location.replace('index.html');
            return;

        }

        // Inlogknop activeren
        loginButton.disabled = false;

    } catch (error) {

        showMessage(
            'Verbinding met Supabase is niet gelukt.',
            'danger'
        );

    }

});
