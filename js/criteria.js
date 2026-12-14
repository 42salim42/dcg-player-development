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
            document.getElementById('teamSelect').value = teamId;
            await loadCriteria();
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
        void loadCriteria();
    });
}

let criteriaLoadVersion = 0;

function renderCriteria(criteria) {
    const container = document.getElementById('criteriaContainer');
    container.replaceChildren();
    if (!criteria.length) {
        showCriteriaState('Nog geen criteria', 'Voeg een criterium toe voor dit team.');
        return;
    }
    const grid = document.createElement('div');
    grid.className = 'row g-3';
    for (const criterion of criteria) {
        const column = document.createElement('div');
        column.className = 'col-12 col-md-6';
        column.innerHTML = `<article class="stat-card d-flex flex-column gap-3">
            <div class="d-flex align-items-start gap-3">
                <i class="bi bi-clipboard-check stat-icon" aria-hidden="true"></i>
                <div class="flex-grow-1" style="min-width:0;overflow-wrap:anywhere">
                    <h5 class="criterion-name mb-1"></h5>
                    <div class="criterion-category text-dcg small"></div>
                </div>
                <span class="criterion-status badge"></span>
            </div>
            <p class="criterion-description mb-0" style="white-space:pre-wrap;overflow-wrap:anywhere"></p>
            <div class="mt-auto pt-3 border-top">
                <div class="criterion-order stat-label mb-3"></div>
                <div class="d-flex flex-wrap gap-2">
                    <button type="button" class="btn btn-outline-secondary flex-fill" disabled><i class="bi bi-pencil me-1"></i>Wijzigen</button>
                    <button type="button" class="btn btn-outline-secondary flex-fill" disabled><i class="bi bi-trash me-1"></i>Verwijderen</button>
                </div>
            </div>
        </article>`;
        column.querySelector('.criterion-name').textContent = criterion.name;
        column.querySelector('.criterion-category').textContent = criterion.category || 'Geen categorie';
        column.querySelector('.criterion-description').textContent = criterion.description || 'Geen omschrijving';
        column.querySelector('.criterion-order').textContent = `Sorteervolgorde: ${criterion.sort_order}`;
        const status = column.querySelector('.criterion-status');
        status.textContent = criterion.active ? 'Actief' : 'Inactief';
        status.classList.add(criterion.active ? 'text-bg-success' : 'text-bg-secondary');
        grid.appendChild(column);
    }
    container.appendChild(grid);
}

function showCriteriaState(title, description) {
    const card = document.createElement('div');
    card.className = 'stat-card text-center py-4';
    const heading = document.createElement('p');
    heading.className = 'mb-1';
    heading.textContent = title;
    const detail = document.createElement('p');
    detail.className = 'stat-label mb-0';
    detail.textContent = description;
    card.append(heading, detail);
    document.getElementById('criteriaContainer').replaceChildren(card);
}

function updateCriteriaStatistics(criteria) {
    const active = criteria.filter(item => item.active).length;
    document.getElementById('criteriaCount').textContent = criteria.length;
    document.getElementById('activeCriteriaCount').textContent = active;
    document.getElementById('inactiveCriteriaCount').textContent = criteria.length - active;
}

async function loadCriteria() {
    const version = ++criteriaLoadVersion;
    const teamId = document.getElementById('teamSelect').value;
    for (const id of ['criteriaCount', 'activeCriteriaCount', 'inactiveCriteriaCount']) {
        document.getElementById(id).textContent = '-';
    }
    if (!availableCriterionTeams.some(team => team.id === teamId)) {
        showCriteriaState('Selecteer een team', 'Kies een team om de criteria te bekijken.');
        return;
    }
    showCriteriaState('Criteria laden...', 'Een moment geduld.');
    try {
        const criteria = [];
        const pageSize = 100;
        for (let offset = 0; ; offset += pageSize) {
            const { data, error } = await supabaseClient.from('criteria')
                .select('id, team_id, name, category, description, sort_order, active')
                .eq('team_id', teamId)
                .order('sort_order', { ascending: true })
                .order('name', { ascending: true })
                .order('id', { ascending: true })
                .range(offset, offset + pageSize - 1);
            if (version !== criteriaLoadVersion) return;
            if (error) throw error;
            criteria.push(...(data || []));
            if (!data || data.length < pageSize) break;
        }
        updateCriteriaStatistics(criteria);
        renderCriteria(criteria);
    } catch (error) {
        if (version !== criteriaLoadVersion) return;
        console.error('Criteria laden mislukt:', error);
        showCriteriaState('Criteria konden niet worden geladen', 'Vernieuw de pagina om opnieuw te proberen.');
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    const addButton = document.getElementById('addCriterionButton');
    addButton.disabled = true;
    try {
        const user = await requireAuth();
        if (!user) return;
        initializeCriterionForm();
        await loadCriterionTeams(user);
        await loadCriteria();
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
