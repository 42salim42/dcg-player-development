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

// Teamoverzicht ophalen
async function loadDashboardTeams() {

    const container = document.getElementById('teamsContainer');

    try {

        const { data: teams, error } = await supabaseClient
            .from('teams')
            .select(`
                id,
                name,
                season,
                players (
                    id,
                    evaluations (id)
                )
            `)
            .order('name', { ascending: true });

        if (error) {
            throw error;
        }

        container.replaceChildren();

        // Controleren of er teams bestaan
        if (teams.length === 0) {

            container.innerHTML = `
                <div class="col-12">
                    <div class="stat-card text-center py-4">

                        <i class="bi bi-people stat-icon"
                           style="font-size: 40px;"></i>

                        <h5 class="mt-3">
                            Nog geen teams
                        </h5>

                        <p class="stat-label mb-0">
                            Voeg je eerste team toe om te beginnen.
                        </p>

                    </div>
                </div>
            `;

            return;

        }

        // Teams weergeven
        teams.forEach(team => {

            const playerCount = team.players?.length ?? 0;

            const evaluationCount = (team.players ?? [])
                .reduce((total, player) => {
                    return total + (player.evaluations?.length ?? 0);
                }, 0);

            const column = document.createElement('div');

            column.className = 'col-12 col-md-6 col-lg-4';

            column.innerHTML = `
                <div class="stat-card">

                    <div class="d-flex align-items-center gap-3">

                        <i class="bi bi-shield-fill stat-icon"
                           style="font-size: 35px;"></i>

                        <div>
                            <h5 class="team-name mb-1"></h5>
                            <div class="team-season stat-label"></div>
                        </div>

                    </div>

                    <hr>

                    <div class="row text-center">

                        <div class="col-6">
                            <div class="stat-number">${playerCount}</div>
                            <div class="stat-label">Speelsters</div>
                        </div>

                        <div class="col-6">
                            <div class="stat-number">${evaluationCount}</div>
                            <div class="stat-label">Evaluaties</div>
                        </div>

                    </div>

                    <button class="btn btn-dcg w-100 mt-3"
                            type="button"
                            disabled>
                        Team bekijken
                        <i class="bi bi-arrow-right"></i>
                    </button>

                </div>
            `;

            column.querySelector('.team-name').textContent =
                team.name;

            column.querySelector('.team-season').textContent =
                'Seizoen ' + (team.season || '-');

            container.appendChild(column);

        });

    } catch (error) {

        console.error('Teams ophalen mislukt:', error);

        container.innerHTML = `
            <div class="col-12">
                <div class="stat-card text-center py-4">
                    <i class="bi bi-exclamation-circle text-danger"></i>
                    <p class="mt-2 mb-0">
                        Teams konden niet worden opgehaald.
                    </p>
                </div>
            </div>
        `;

    }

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

// Live statistieken en teams laden
await Promise.all([
    loadDashboardStatistics(),
    loadDashboardTeams()
]);

    } catch (error) {

        console.error('Dashboard fout:', error);

        showMessage(
            'Het dashboard kon niet volledig worden geladen.',
            'danger'
        );

    }

});
