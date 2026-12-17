(() => {
    'use strict';

    const el = id => document.getElementById(id);

    const roleLabels = {
        owner: 'Teameigenaar',
        head_coach: 'Hoofdtrainer',
        assistant_coach: 'Assistent-trainer'
    };

    let teams = [];
    let activeTeamId = '';
    let busy = false;
    let listReady = false;
    let rowControls = [];


    // Veilig tekst weergeven

    function createNode(tag, className, value) {
        const node = document.createElement(tag);

        node.className = className || '';

        if (value != null) {
            node.textContent = value;
        }

        return node;
    }


    // Meldingen

    function showStatus(message, type = 'info') {
        const container = el('messageContainer');

        container.replaceChildren();

        if (!message) return;

        const alert = createNode(
            'div',
            'alert alert-' + type,
            message
        );

        container.appendChild(alert);
    }


    // Gebruikersvriendelijke foutmeldingen

    function readableError(error) {

        const allowed = new Set([
            'Ongeldige trainerrol',
            'Ongeldig e-mailadres',
            'Geen geschikt bevestigd trainersaccount gevonden',
            'Ongeldige trainer of teameigenaar',
            'Trainer is al gekoppeld',
            'Trainerkoppeling niet gevonden'
        ]);

        if (allowed.has(error?.message)) {
            return error.message + '.';
        }

        if (error?.code === '42501') {
            return 'Je hebt geen rechten om deze actie uit te voeren.';
        }

        return 'De actie kon niet worden uitgevoerd. Probeer het opnieuw.';
    }


    // Beveiligde databasefuncties aanroepen

    async function rpc(name, parameters) {

        const { data, error } = await supabaseClient.rpc(
            name,
            parameters
        );

        if (error) throw error;

        return data;
    }


    // Knoppen en formulierstatus bijwerken

    function updateControls() {

        const disabled = busy || !listReady;

        el('teamSelect').disabled =
            busy || teams.length === 0;

        el('trainerEmail').disabled = disabled;
        el('trainerRole').disabled = disabled;
        el('addTrainerButton').disabled = disabled;

        for (const control of rowControls) {

            control.select.disabled = disabled;

            control.save.disabled =
                disabled ||
                control.select.value === control.originalRole;

            control.remove.disabled = disabled;
        }
    }


    // Alleen teams waarvan gebruiker eigenaar is

    async function loadTeams(userId) {

        const rows = [];

        for (let start = 0; ; start += 500) {

            const { data, error } = await supabaseClient
                .from('teams')
                .select('id, name, season')
                .eq('trainer_id', userId)
                .order('name')
                .order('id')
                .range(start, start + 499);

            if (error) throw error;

            rows.push(...data);

            if (data.length < 500) break;
        }

        teams = rows;

        const select = el('teamSelect');

        select.replaceChildren(
            new Option('Selecteer een team', '')
        );

        for (const team of teams) {

            select.add(
                new Option(
                    `${team.name} (${team.season || '-'})`,
                    team.id
                )
            );
        }

        return teams;
    }


    // Trainerkaart maken

    function createTrainerRow(trainer) {

        const row = createNode(
            'article',
            'trainer-row mb-3'
        );

        const header = createNode(
            'div',
            'd-flex flex-wrap justify-content-between align-items-start gap-2'
        );

        const info = createNode(
            'div',
            'flex-grow-1'
        );

        info.append(
            createNode(
                'div',
                'fw-bold trainer-name',
                trainer.full_name || 'Trainer'
            ),
            createNode(
                'div',
                'text-muted small trainer-email',
                trainer.email || ''
            )
        );

        const badge = createNode(
            'span',
            trainer.role === 'owner'
                ? 'badge bg-success'
                : 'badge bg-secondary',
            roleLabels[trainer.role] || 'Onbekende rol'
        );

        header.append(info, badge);
        row.append(header);


        // Eigenaar kan niet worden gewijzigd

        if (trainer.role === 'owner') {

            row.append(
                createNode(
                    'p',
                    'text-muted small mt-3 mb-0',
                    'De eigenaar beheert de teamtoegang.'
                )
            );

            return row;
        }


        // Trainerrol selecteren

        const controls = createNode(
            'div',
            'trainer-controls mt-3'
        );

        const select = createNode(
            'select',
            'form-select mb-2'
        );

        select.setAttribute(
            'aria-label',
            'Trainerrol van ' + trainer.full_name
        );

        select.add(
            new Option(
                'Assistent-trainer',
                'assistant_coach'
            )
        );

        select.add(
            new Option(
                'Hoofdtrainer',
                'head_coach'
            )
        );

        select.value = trainer.role;


        const save = createNode(
            'button',
            'btn btn-dcg w-100 mb-2',
            'Rol opslaan'
        );

        save.type = 'button';


        const remove = createNode(
            'button',
            'btn btn-outline-danger w-100',
            'Ontkoppelen'
        );

        remove.type = 'button';


        select.addEventListener(
            'change',
            updateControls
        );


        // Rol wijzigen

        save.addEventListener('click', async () => {

            const newRole = select.value;

            if (newRole === trainer.role) return;

            const confirmed = window.confirm(
                `${trainer.full_name} wijzigen naar ` +
                `${roleLabels[newRole]}?`
            );

            if (!confirmed) return;

            await runMutation(
                'change_team_trainer_role',
                {
                    p_trainer_id: trainer.trainer_id,
                    p_role: newRole
                },
                'De trainerrol is gewijzigd.'
            );
        });


        // Trainer ontkoppelen

        remove.addEventListener('click', async () => {

            const confirmed = window.confirm(
                `${trainer.full_name} ontkoppelen?\n\n` +
                'De trainer verliest toegang tot dit team. ' +
                'Het account en bestaande evaluaties blijven behouden.'
            );

            if (!confirmed) return;

            await runMutation(
                'remove_team_trainer',
                {
                    p_trainer_id: trainer.trainer_id
                },
                'De trainer is ontkoppeld.'
            );
        });


        rowControls.push({
            select,
            save,
            remove,
            originalRole: trainer.role
        });

        controls.append(select, save, remove);

        row.appendChild(controls);

        return row;
    }


    // Trainerslijst laden

    async function refreshList() {

        listReady = false;
        rowControls = [];

        const container = el('trainerList');

        container.textContent = 'Trainers laden...';

        const role = await rpc(
            'get_my_team_role',
            {
                p_team_id: activeTeamId
            }
        );

        if (role !== 'owner') {

            throw {
                code: '42501'
            };
        }


        const trainers = await rpc(
            'list_team_trainers',
            {
                p_team_id: activeTeamId
            }
        );

        if (!Array.isArray(trainers)) {
            throw new Error('Ongeldige trainerslijst');
        }

        trainers.sort((a, b) => {

            if (a.role === 'owner') return -1;
            if (b.role === 'owner') return 1;

            return String(a.full_name || '')
                .localeCompare(
                    String(b.full_name || ''),
                    'nl'
                );
        });

        container.replaceChildren();

        for (const trainer of trainers) {
            container.appendChild(
                createTrainerRow(trainer)
            );
        }

        listReady = true;

        updateControls();
    }


    // Geselecteerd team wijzigen

    async function chooseTeam() {

        if (busy) return;

        activeTeamId = el('teamSelect').value;

        listReady = false;
        rowControls = [];

        showStatus('');

        const team = teams.find(
            t => t.id === activeTeamId
        );

        el('teamTitle').textContent =
            team ? team.name : '';

        if (!team) {

            el('trainerList').textContent =
                'Selecteer eerst een team.';

            updateControls();

            return;
        }

        busy = true;
        updateControls();

        try {

            await refreshList();

        } catch (error) {

            el('trainerList').textContent =
                'Trainers konden niet worden geladen.';

            showStatus(
                readableError(error),
                'danger'
            );

        } finally {

            busy = false;
            updateControls();
        }
    }


    // Toevoegen, wijzigen en verwijderen uitvoeren

    async function runMutation(
        functionName,
        parameters,
        successMessage
    ) {

        if (busy || !listReady || !activeTeamId) {
            return;
        }

        busy = true;
        updateControls();

        showStatus('Wijzigingen verwerken...');

        try {

            await rpc(
                functionName,
                {
                    p_team_id: activeTeamId,
                    ...parameters
                }
            );

            if (functionName === 'add_team_trainer') {

                el('trainerEmail').value = '';

                el('trainerRole').value =
                    'assistant_coach';
            }


            try {

                await refreshList();

                showStatus(
                    successMessage,
                    'success'
                );

            } catch (error) {

                listReady = false;

                el('trainerList').textContent =
                    'Vernieuw de pagina om de lijst te laden.';

                showStatus(
                    'De wijziging is opgeslagen, ' +
                    'maar de lijst kon niet worden vernieuwd.',
                    'warning'
                );
            }

        } catch (error) {

            if (error?.code === '42501') {

                listReady = false;
                rowControls = [];

                el('trainerList').textContent =
                    'Geen toegang tot trainerbeheer.';
            }

            showStatus(
                readableError(error),
                'danger'
            );

        } finally {

            busy = false;
            updateControls();
        }
    }


    // Trainer toevoegen

    async function addTrainer(event) {

        event.preventDefault();

        if (busy || !listReady) return;

        const email = el('trainerEmail')
            .value.trim();

        const role = el('trainerRole').value;

        if (
            !email ||
            !['head_coach', 'assistant_coach'].includes(role)
        ) {

            showStatus(
                'Vul een geldig e-mailadres en trainerrol in.',
                'warning'
            );

            return;
        }

        const confirmed = window.confirm(
            `${email} krijgt toegang tot dit team als ` +
            `${roleLabels[role]}. Doorgaan?`
        );

        if (!confirmed) return;

        await runMutation(
            'add_team_trainer',
            {
                p_email: email,
                p_role: role
            },
            'De trainer is succesvol gekoppeld.'
        );
    }


    // Pagina initialiseren

    document.addEventListener(
        'DOMContentLoaded',
        async () => {

            try {

                const user = await requireAuth();

                if (!user) return;


                await loadTeams(user.id);


                el('teamSelect').addEventListener(
                    'change',
                    chooseTeam
                );

                el('addTrainerForm').addEventListener(
                    'submit',
                    addTrainer
                );


                if (!teams.length) {

                    el('trainerList').textContent =
                        'Je bent geen eigenaar van een team.';

                    showStatus(
                        'Trainerbeheer is alleen beschikbaar ' +
                        'voor teameigenaren.',
                        'info'
                    );

                    updateControls();

                    return;
                }


                const requestedTeam =
                    new URLSearchParams(location.search)
                        .get('team');


                if (requestedTeam) {

                    if (
                        teams.some(
                            t => t.id === requestedTeam
                        )
                    ) {

                        el('teamSelect').value =
                            requestedTeam;

                    } else {

                        showStatus(
                            'Je bent geen eigenaar van het geselecteerde team.',
                            'warning'
                        );

                        updateControls();

                        return;
                    }

                } else if (teams.length === 1) {

                    el('teamSelect').value =
                        teams[0].id;
                }


                await chooseTeam();

            } catch (error) {

                showStatus(
                    'Trainerbeheer kon niet worden geladen.',
                    'danger'
                );

                updateControls();
            }

        }
    );

})();
