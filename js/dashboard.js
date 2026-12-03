// DCG Player Development
// Dashboard functionaliteit

// Aantal records ophalen uit Supabase
async function getRecordCount(table) {

    const { count, error } = await supabaseClient
        .from(table)
        .select('id', {
            count: 'exact',
            head: true
        });

    if (error) {
        throw error;
    }

    return count ?? 0;

}


// Dashboard statistieken laden
async function loadDashboardStatistics() {

    const statistics = [
        {
            table: 'players',
            element: 'playerCount'
        },
        {
            table: 'evaluations',
            element: 'evaluationCount'
        },
        {
            table: 'development_blocks',
            element: 'blockCount'
        }
    ];

    await Promise.all(

        statistics.map(async (stat) => {

            const element = document.getElementById(stat.element);

            try {

                const count = await getRecordCount(stat.table);

                element.textContent = count;

            } catch (error) {

                element.textContent = '-';

                console.error(
                    'Statistiek ophalen mislukt:',
                    stat.table,
                    error
                );

                showMessage(
                    'Niet alle statistieken konden worden geladen.',
                    'warning'
                );

            }

        })

    );

}


// Dashboard initialiseren
document.addEventListener('DOMContentLoaded', async () => {

    const trainerName = document.getElementById('trainerName');
    const logoutButton = document.getElementById('logoutButton');

    try {

        // Sessie controleren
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

        // Naam trainer weergeven
        if (trainerName) {
            trainerName.textContent = profile.full_name;
        }

        // Live statistieken laden
        await loadDashboardStatistics();

    } catch (error) {

        console.error('Dashboard fout:', error);

        showMessage(
            'Het dashboard kon niet volledig worden geladen.',
            'danger'
        );

    }

});
