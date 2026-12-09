'use strict';

// DCG Player Development - Criteriabeheer
const CRITERION_CATEGORIES = ['Techniek', 'Tactiek', 'Fysiek', 'Mentaal', 'Overig'];
let availableCriterionTeams = [];

function initializeCriterionForm() {
    const modal = document.getElementById('addCriterionModal');
    const form = document.getElementById('addCriterionForm');
    const saveButton = document.getElementById('saveCriterionButton');
    const message = document.getElementById('addCriterionMessage');
    const formTeam = document.getElementById('criterionTeam');
    saveButton.disabled = true;
    modal.addEventListener('show.bs.modal', event => {
        if (!availableCriterionTeams.length) {
            event.preventDefault();
            return;
        }
        form.reset();
        message.replaceChildren();
        formTeam.value = document.getElementById('teamSelect').value;
        document.getElementById('criterionSortOrder').value = '0';
        document.getElementById('criterionActive').checked = true;
        saveButton.disabled = true;
    });
    modal.addEventListener('shown.bs.modal', () => {
        document.getElementById('criterionName').focus();
    });
    form.addEventListener('submit', event => event.preventDefault());
}

async function loadCriterionTeams(user) {
    const teamSelect = document.getElementById('teamSelect');
    const formTeam = document.getElementById('criterionTeam');
    const addButton = document.getElementById('addCriterionButton');
    const { data, error } = await supabaseClient.from('teams')
        .select('id, name, season')
        .eq('trainer_id', user.id)
        .order('name', { ascending: true })
        .order('season', { ascending: false });
    if (error) throw error;
    availableCriterionTeams = data || [];
    for (const select of [teamSelect, formTeam]) {
        select.replaceChildren(new Option('Selecteer een team', ''));
        for (const team of availableCriterionTeams) {
            select.add(new Option(`${team.name} - ${team.season}`, team.id));
        }
        select.disabled = !availableCriterionTeams.length;
        if (availableCriterionTeams.length === 1) {
            select.value = availableCriterionTeams[0].id;
        }
    }
    addButton.disabled = !availableCriterionTeams.length;
    if (!availableCriterionTeams.length) {
        showMessage('Maak eerst een team aan via het dashboard.', 'warning');
    }
    teamSelect.addEventListener('change', () => {
        formTeam.value = teamSelect.value;
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    const addButton = document.getElementById('addCriterionButton');
    addButton.disabled = true;
    try {
        const user = await requireAuth();
        if (!user) return;
        initializeCriterionForm();
        await loadCriterionTeams(user);
        console.info('Criteriabeheer: initialisatie voltooid.');
    } catch (error) {
        availableCriterionTeams = [];
        addButton.disabled = true;
        document.getElementById('teamSelect').disabled = true;
        document.getElementById('criterionTeam').disabled = true;
        console.error('Criteriabeheer: initialisatie mislukt.', error);
        showMessage('Criteriabeheer kon niet worden geïnitialiseerd.', 'danger');
    }
});
