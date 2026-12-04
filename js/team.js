// DCG Player Development
// Teamdetailpagina

let currentTeam = null;

// Team-ID ophalen uit de URL
function getTeamId() {

    const params = new URLSearchParams(window.location.search);

    return params.get('id');

}

// Teamgegevens ophalen
async function loadTeamDetails(teamId, user) {

    const { data: team, error } = await supabaseClient
        .from('teams')
        .select('id, name, season, trainer_id')
        .eq('id', teamId)
        .eq('trainer_id', user.id)
        .maybeSingle();

    if (error) {
        throw error;
    }

    if (!team) {
        throw new Error('Team niet gevonden of geen toegang.');
    }

    currentTeam = team;

    document.getElementById('teamName').textContent =
        team.name;

    document.getElementById('teamSeason').textContent =
        'Seizoen ' + (team.season || '-');

    document.title =
        team.name + ' | DCG Player Development';

    document.getElementById('managePlayersLink').href =
        'spelers.html?team=' + encodeURIComponent(team.id);

    document.getElementById('manageEvaluationsLink').href =
        'evaluatie.html?team=' + encodeURIComponent(team.id);

}

// Aantal teamrecords ophalen
async function getTeamRecordCount(table, teamId) {

    const { count, error } = await supabaseClient
        .from(table)
        .select('id', {
            count: 'exact',
            head: true
        })
        .eq('team_id', teamId);

    if (error) {
        throw error;
    }

    return count ?? 0;

}

// Aantal evaluaties binnen het team ophalen
async function getTeamEvaluationCount(teamId) {

    const { count, error } = await supabaseClient
        .from('evaluations')
        .select('id, players!inner(team_id)', {
            count: 'exact',
            head: true
        })
        .eq('players.team_id', teamId);

    if (error) {
        throw error;
    }

    return count ?? 0;

}

// Teamstatistieken laden
async function loadTeamStatistics(teamId) {

    const statistics = [

        {
            element: 'playerCount',
            load: () => getTeamRecordCount('players', teamId)
        },

        {
            element: 'evaluationCount',
            load: () => getTeamEvaluationCount(teamId)
        },

        {
            element: 'criteriaCount',
            load: () => getTeamRecordCount('criteria', teamId)
        },

        {
            element: 'blockCount',
            load: () => getTeamRecordCount(
                'development_blocks',
                teamId
            )
        }

    ];

    await Promise.all(

        statistics.map(async stat => {

            const element =
                document.getElementById(stat.element);

            try {

                element.textContent = await stat.load();

            } catch (error) {

                element.textContent = '-';

                console.error(
                    'Teamstatistiek ophalen mislukt:',
                    stat.element,
                    error
                );

                showMessage(
                    'Niet alle teamstatistieken konden worden geladen.',
                    'warning'
                );

            }

        })

    );

}

// Speelsters van het team ophalen
async function loadTeamPlayers(teamId) {

    const container =
        document.getElementById('teamPlayersContainer');

    try {

        const { data: players, error } = await supabaseClient
            .from('players')
            .select(`
                id,
                first_name,
                last_name,
                position,
                shirt_number
            `)
            .eq('team_id', teamId)
            .order('first_name', { ascending: true })
            .order('last_name', { ascending: true });

        if (error) {
            throw error;
        }

        container.replaceChildren();

        // Geen speelsters gevonden
        if (players.length === 0) {

            container.innerHTML = `
                <div class="stat-card text-center py-4">

                    <i class="bi bi-people stat-icon"
                       style="font-size: 40px;"></i>

                    <h5 class="mt-3">
                        Nog geen speelsters
                    </h5>

                    <p class="stat-label mb-0">
                        Voeg je eerste speelster toe.
                    </p>

                </div>
            `;

            return;

        }

        // Speelsters weergeven
        const grid = document.createElement('div');

        grid.className = 'row g-3';

        players.forEach(player => {

            const playerName = [
                player.first_name,
                player.last_name
            ].filter(Boolean).join(' ');

            const column = document.createElement('div');

            column.className = 'col-12 col-md-6 col-lg-4';

            column.innerHTML = `
                <div class="stat-card">

                    <div class="d-flex align-items-center gap-3">

                        <div class="d-flex align-items-center
                                    justify-content-center
                                    rounded-circle"
                             style="width: 50px;
                                    height: 50px;
                                    flex-shrink: 0;
                                    background: #442039;
                                    color: #ec4899;
                                    font-weight: bold;">

                            <span class="player-initial"></span>

                        </div>

                        <div class="flex-grow-1">

                            <div class="player-name fw-bold"></div>

                            <div class="player-position stat-label"></div>

                        </div>

                        <div class="player-number fw-bold text-dcg"></div>

                    </div>

                    <button class="btn btn-dcg w-100 mt-3"
                            type="button"
                            disabled>

                        Speelster bekijken

                        <i class="bi bi-arrow-right"></i>

                    </button>

                </div>
            `;

            column.querySelector('.player-initial').textContent =
                playerName.charAt(0).toUpperCase();

            column.querySelector('.player-name').textContent =
                playerName;

            column.querySelector('.player-position').textContent =
                player.position || 'Geen positie';

            column.querySelector('.player-number').textContent =
                player.shirt_number != null
                    ? '#' + player.shirt_number
                    : '-';

            grid.appendChild(column);

        });

        container.appendChild(grid);

    } catch (error) {

        console.error('Speelsters ophalen mislukt:', error);

        container.innerHTML = `
            <div class="stat-card text-center py-4">

                <i class="bi bi-exclamation-circle text-danger"></i>

                <p class="mt-2 mb-0">
                    Speelsters konden niet worden opgehaald.
                </p>

            </div>
        `;

    }

}

// Teamdetailpagina initialiseren
document.addEventListener('DOMContentLoaded', async () => {

    try {

        const user = await requireAuth();

        if (!user) {
            return;
        }

        const teamId = getTeamId();

        // Controleren of een geldig team-ID aanwezig is
        const uuidPattern =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

        if (!teamId || !uuidPattern.test(teamId)) {

            window.location.replace('index.html');

            return;

        }

        // Eerst team en toegangsrechten controleren
        await loadTeamDetails(teamId, user);

        // Daarna teamgegevens ophalen
        await Promise.all([

            loadTeamStatistics(teamId),

            loadTeamPlayers(teamId)

        ]);

    } catch (error) {

        console.error('Teamdetailpagina fout:', error);

        document.getElementById('teamName').textContent =
            'Team niet beschikbaar';

        document.getElementById('teamPlayersContainer')
            .replaceChildren();

        document.getElementById('managePlayersLink')
            .removeAttribute('href');

        document.getElementById('manageEvaluationsLink')
            .removeAttribute('href');

        showMessage(
            'Het team kon niet worden geladen of je hebt geen toegang.',
            'danger'
        );

    }

});
