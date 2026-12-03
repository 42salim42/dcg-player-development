// DCG Player Development
// Dashboard functionaliteit

document.addEventListener('DOMContentLoaded', async () => {

    const trainerName = document.getElementById('trainerName');
    const logoutButton = document.getElementById('logoutButton');

    try {

        // Controleren of trainer is ingelogd
        const user = await requireAuth();

        if (!user) {
            return;
        }

        // Uitlogknop activeren
        logoutButton.disabled = false;

        logoutButton.addEventListener('click', async () => {

            logoutButton.disabled = true;

            clearMessage();

            try {

                await logout();

            } catch (error) {

                showMessage(
                    'Uitloggen is niet gelukt. Probeer het opnieuw.',
                    'danger'
                );

                logoutButton.disabled = false;

            }

        });

        // Trainersprofiel ophalen
        const profile = await getTrainerProfile();

        if (!profile) {
            throw new Error('Trainersprofiel niet gevonden.');
        }

        // Naam van trainer weergeven
        if (trainerName) {
            trainerName.textContent = profile.full_name;
        }

    } catch (error) {

        console.error('Dashboard fout:', error);

        showMessage(
            'Het trainersprofiel kon niet worden opgehaald.',
            'danger'
        );

    }

});
