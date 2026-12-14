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
    let saving = false;
    const fields = [...form.querySelectorAll("input, select, textarea, button")];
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
        saveButton.disabled = false;
    });
    modal.addEventListener('shown.bs.modal', () => {
        document.getElementById('criterionName').focus();
    });
    modal.addEventListener('hide.bs.modal', event => {
        if (saving) event.preventDefault();
    });
    function formError(text) {
        const alert = document.createElement('div');
        alert.className = 'alert alert-danger';
        alert.setAttribute('role', 'alert');
        alert.textContent = text;
        message.replaceChildren(alert);
    }
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (saving) return;
        message.replaceChildren();
        const teamId = formTeam.value;
        const name = document.getElementById('criterionName').value.trim();
        const category = document.getElementById('criterionCategory').value;
        const description = document.getElementById('criterionDescription').value.trim();
        const rawOrder = document.getElementById('criterionSortOrder').value;
        const sortOrder = Number(rawOrder);
        if (!availableCriterionTeams.some(team => team.id === teamId)) {
            return formError('Selecteer een geldig team.');
        }
        if (!name || name.length > 100) return formError('Vul een naam van 1 tot 100 tekens in.');
        if (category && !CRITERION_CATEGORIES.includes(category)) return formError('Selecteer een geldige categorie.');
        if (description.length > 1000) return formError('De omschrijving mag maximaal 1000 tekens bevatten.');
        if (!rawOrder.trim() || !Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 2147483647) {
            return formError('Vul een geldig geheel getal vanaf 0 in.');
        }
        const payload = {
            team_id: teamId, name, category: category || null,
            description: description || null, sort_order: sortOrder,
            active: document.getElementById('criterionActive').checked
        };
        const previous = fields.map(field => field.disabled);
        const closeButton = modal.querySelector('.btn-close');
        saving = true;
        fields.forEach(field => field.disabled = true);
        closeButton.disabled = true;
        try {
            const user = await requireAuth();
            if (!user) return;
            const { error } = await supabaseClient.from('criteria').insert(payload);
            if (error) throw error;
            saving = false;
            bootstrap.Modal.getOrCreateInstance(modal).hide();
            form.reset();
            showMessage(`Criterium "${name}" is succesvol opgeslagen.`, 'success');
        } catch (error) {
            if (error.code === '23505') {
                formError('Er bestaat al een criterium met deze naam binnen dit team.');
            } else if (error.code === '42501') {
                formError('Je hebt geen toestemming om dit criterium toe te voegen.');
            } else if (['23514', '23502', '23503'].includes(error.code)) {
                formError('De gegevens zijn ongeldig of het team bestaat niet meer.');
            } else {
                formError('Opslaan kon niet worden bevestigd. Controleer de gegevens voordat je opnieuw probeert.');
            }
            console.error('Criterium opslaan mislukt:', error);
        } finally {
            saving = false;
            fields.forEach((field, index) => field.disabled = previous[index]);
            closeButton.disabled = false;
        }
    });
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
