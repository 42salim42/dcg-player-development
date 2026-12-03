// DCG Player Development
// Centrale sessiecontrole voor interne pagina's

document.addEventListener('DOMContentLoaded', async () => {

    try {

        // Controleren of gebruiker is ingelogd
        const user = await requireAuth();

        if (!user) {
            return;
        }

        // Pagina zichtbaar maken
        document.body.style.visibility = 'visible';

    } catch (error) {

        console.error('Sessiecontrole mislukt:', error);

        window.location.replace('login.html');

    }

});

// Sessie opnieuw controleren bij terugnavigeren
window.addEventListener('pageshow', async (event) => {

    if (event.persisted) {

        document.body.style.visibility = 'hidden';

        try {

            const user = await requireAuth();

            if (user) {
                document.body.style.visibility = 'visible';
            }

        } catch (error) {

            window.location.replace('login.html');

        }

    }

});
