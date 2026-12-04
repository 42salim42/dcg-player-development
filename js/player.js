// DCG Player Development
// Individueel spelersprofiel

let currentPlayer = null;


// Spelersprofiel initialiseren
document.addEventListener('DOMContentLoaded', async () => {

    try {

        const user = await requireAuth();

        if (!user) {
            return;
        }

        // Tijdelijk het profielontwerp tonen
        document.getElementById('playerLoading')
            .hidden = true;

        document.getElementById('playerContent')
            .hidden = false;

    } catch (error) {

        console.error(
            'Spelersprofiel initialiseren mislukt:',
            error
        );

        document.getElementById('playerLoading')
            .hidden = true;

        showMessage(
            'Het spelersprofiel kon niet worden geladen.',
            'danger'
        );

    }

});
