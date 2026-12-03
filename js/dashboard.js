// DCG Player Development
// Dashboard functionaliteit

document.addEventListener('DOMContentLoaded', async () => {

    const trainerName = document.getElementById('trainerName');

    try {

        // Controleren of trainer is ingelogd
        const user = await requireAuth();

        if (!user) {
            return;
        }

        // Trainersprofiel ophalen
        const profile = await getTrainerProfile();

        if (!profile) {
            throw new Error('Trainersprofiel niet gevonden.');
        }

        // Naam van trainer weergeven
        if (trainerName) {
            trainerName.textContent = profile.full_name;
        }

        showMessage(
            'Trainersprofiel succesvol opgehaald.',
            'success'
        );

    } catch (error) {

        console.error('Dashboard fout:', error);

        showMessage(
            'Het trainersprofiel kon niet worden opgehaald.',
            'danger'
        );

    }

});
