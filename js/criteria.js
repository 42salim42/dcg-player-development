'use strict';

// DCG Player Development - Criteriabeheer
const CRITERION_CATEGORIES = ['Techniek', 'Tactiek', 'Fysiek', 'Mentaal', 'Gedrag', 'Overig'];
let availableCriterionTeams = [];

const criterionTeamRoles = new Map();
const criterionRoleLabels = Object.freeze({
    owner: 'Teameigenaar',
    head_coach: 'Hoofdtrainer',
    assistant_coach: 'Assistent-trainer'
});

async function fetchCriterionTeamRole(teamId) {
    try {
        const {data, error} = await supabaseClient.rpc('get_my_team_role', {p_team_id: teamId});
        if (error) throw error;
        return typeof data === 'string' &&
            Object.prototype.hasOwnProperty.call(criterionRoleLabels, data) ? data : null;
    } catch (error) {
        console.error('Teamrol ophalen mislukt:', error?.code || 'onbekend');
        return null;
    }
}

function canManageCriterionTeam(teamId) {
    const role = criterionTeamRoles.get(teamId);
    return role === 'owner' || role === 'head_coach';
}

function canManageSelectedCriterionTeam(teamId = document.getElementById('teamSelect').value) {
    return teamId === document.getElementById('teamSelect').value && canManageCriterionTeam(teamId);
}

function fillCriterionTeamOptions() {
    const teamSelect = document.getElementById('teamSelect');
    const formTeam = document.getElementById('criterionTeam');
    const selected = teamSelect.value;
    teamSelect.replaceChildren(new Option('Selecteer een team', ''));
    formTeam.replaceChildren(new Option('Selecteer een team', ''));
    for (const team of availableCriterionTeams) {
        const role = criterionRoleLabels[criterionTeamRoles.get(team.id)] || 'Rol niet beschikbaar';
        const label = `${team.name} - ${team.season || '-'} · ${role}`;
        teamSelect.add(new Option(label, team.id));
        if (canManageCriterionTeam(team.id)) formTeam.add(new Option(label, team.id));
    }
    teamSelect.value = availableCriterionTeams.some(t => t.id === selected) ? selected : '';
    teamSelect.disabled = availableCriterionTeams.length === 0;
    formTeam.disabled = !availableCriterionTeams.some(t => canManageCriterionTeam(t.id));
}

function syncCriterionTeamActions() {
    const selected = document.getElementById('teamSelect').value;
    const canManage = canManageCriterionTeam(selected);
    const addButton = document.getElementById('addCriterionButton');
    addButton.hidden = !canManage;
    addButton.disabled = !canManage;
    document.getElementById('criterionTeam').value = canManage ? selected : '';
    document.getElementById('criteriaPageDescription').textContent =
        canManage ? 'Beheer de beoordelingscriteria per team.' : 'Bekijk de beoordelingscriteria per team.';
    syncStandardCriteriaButton();
}

// Hercontrole vlak voor iedere mutatie; Supabase-RLS blijft leidend.
async function assertCriterionManagement(teamId) {
    const role = await fetchCriterionTeamRole(teamId);
    const previous = criterionTeamRoles.get(teamId);
    criterionTeamRoles.set(teamId, role);
    if (previous !== role) {
        fillCriterionTeamOptions();
        syncCriterionTeamActions();
        if (criteriaReady) applyCriterionFilters();
    }
    if (!canManageCriterionTeam(teamId)) {
        throw Object.assign(new Error('Geen beheerrechten voor dit team.'), {code: '42501'});
    }
}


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
        if (!canManageSelectedCriterionTeam()) {
            event.preventDefault();
            showMessage('Je hebt geen beheerrechten voor het geselecteerde team.', 'warning');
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
        if (!canManageSelectedCriterionTeam() || !canManageCriterionTeam(teamId)) {
            return formError('Selecteer een team waarvoor je beheerrechten hebt.');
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
            await assertCriterionManagement(teamId);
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
            if (!canManageSelectedCriterionTeam()) saveButton.disabled = true;
            closeButton.disabled = false;
        }
    });
}

async function loadCriterionTeams() {
    const teamSelect = document.getElementById('teamSelect');
    const { data, error } = await supabaseClient.from('teams')
        .select('id, name, season')
        .order('name', { ascending: true })
        .order('season', { ascending: false });
    if (error) throw error;
    availableCriterionTeams = data || [];
    criterionTeamRoles.clear();
    const roles = await Promise.all(availableCriterionTeams.map(team => fetchCriterionTeamRole(team.id)));
    availableCriterionTeams.forEach((team, i) => criterionTeamRoles.set(team.id, roles[i]));
    fillCriterionTeamOptions();
    if (availableCriterionTeams.length === 1) teamSelect.value = availableCriterionTeams[0].id;
    syncCriterionTeamActions();
    if (!availableCriterionTeams.length) {
        showMessage('Je hebt nog geen toegankelijk team.', 'warning');
    } else if (roles.some(role => role === null)) {
        showMessage('Niet alle teamrollen konden worden vastgesteld. Beheeracties blijven voor die teams geblokkeerd.', 'warning');
    }
    teamSelect.addEventListener('change', () => {
        for (const id of ['searchCriterion', 'categoryFilter', 'statusFilter']) document.getElementById(id).value = '';
        void loadCriteria();
    });
}


let criteriaLoadVersion = 0;
let loadedCriteria = [];
let criteriaReady = false;

function setCriterionFiltersEnabled(enabled) {
    for (const id of ['searchCriterion', 'categoryFilter', 'statusFilter', 'resetFiltersButton']) {
        document.getElementById(id).disabled = !enabled;
    }
}

function applyCriterionFilters() {
    if (!criteriaReady) return;
    const search = document.getElementById('searchCriterion').value.trim().toLocaleLowerCase('nl-NL');
    const category = document.getElementById('categoryFilter').value;
    const status = document.getElementById('statusFilter').value;
    const filtered = loadedCriteria.filter(c =>
        c.name.toLocaleLowerCase('nl-NL').includes(search) &&
        (!category || c.category === category) &&
        (!status || c.active === (status === 'active'))
    );
    renderCriteria(filtered);
    const container = document.getElementById('criteriaContainer');
    const count = document.createElement('p');
    count.className = 'stat-label mb-3';
    count.textContent = `${filtered.length} van ${loadedCriteria.length} criteria gevonden`;
    container.prepend(count);
}

function initializeCriterionFilters() {
    document.getElementById('searchCriterion').addEventListener('input', applyCriterionFilters);
    document.getElementById('categoryFilter').addEventListener('change', applyCriterionFilters);
    document.getElementById('statusFilter').addEventListener('change', applyCriterionFilters);
    document.getElementById('resetFiltersButton').addEventListener('click', () => {
        for (const id of ['searchCriterion', 'categoryFilter', 'statusFilter']) {
            document.getElementById(id).value = '';
        }
        applyCriterionFilters();
    });
    setCriterionFiltersEnabled(false);
    const icon = document.getElementById('criteriaCount').previousElementSibling;
    if (icon && icon.tagName === 'I') icon.className = 'bi bi-list-check stat-icon';
}

function renderCriteria(criteria) {
    const container = document.getElementById('criteriaContainer');
    container.replaceChildren();
    if (!criteria.length) {
        if (loadedCriteria.length) {
            showCriteriaState('Geen criteria gevonden', 'Pas je zoekopdracht of filters aan.');
        } else {
            showCriteriaState('Nog geen criteria', canManageSelectedCriterionTeam() ? 'Voeg een criterium toe voor dit team.' : 'Er zijn nog geen criteria voor dit team.');
        }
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
                <div class="criterion-actions">
                <div class="form-check form-switch mb-3">
                    <input class="form-check-input criterion-active-switch" type="checkbox" role="switch">
                    <label class="form-check-label criterion-active-label">Actief criterium</label>
                </div>
                <div class="d-flex flex-wrap gap-2">
                    <button type="button" class="btn btn-outline-light flex-fill edit-criterion-button"><i class="bi bi-pencil me-1"></i>Wijzigen</button>
                    <button type="button" class="btn btn-outline-danger flex-fill delete-criterion-button"><i class="bi bi-trash me-1"></i>Verwijderen</button>
                </div>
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
        if (canManageSelectedCriterionTeam(criterion.team_id)) {
            column.querySelector('.edit-criterion-button').addEventListener('click', () => openCriterionEditor(criterion));
            column.querySelector('.delete-criterion-button').addEventListener('click', () => openCriterionDeletion(criterion));
            const toggle = column.querySelector('.criterion-active-switch');
            toggle.id = 'criterion-active-' + criterion.id;
            toggle.checked = criterion.active;
            toggle.disabled = statusSaving;
            column.querySelector('.criterion-active-label').htmlFor = toggle.id;
            toggle.addEventListener('change', () => changeCriterionStatus(criterion, toggle));
        } else {
            column.querySelector('.criterion-actions').remove();
        }
        grid.appendChild(column);
    }
    container.appendChild(grid);
}

let statusSaving = false;

async function changeCriterionStatus(criterion, toggle) {
    const next = toggle.checked;
    toggle.checked = criterion.active;
    if (statusSaving || !criteriaReady || !canManageSelectedCriterionTeam(criterion.team_id) || next === criterion.active) return;
    if (!next && !window.confirm(`Criterium "${criterion.name}" deactiveren? Historische scores blijven behouden.`)) return;
    statusSaving = true;
    document.querySelectorAll('.criterion-active-switch').forEach(el => el.disabled = true);
    try {
        const user = await requireAuth();
        if (!user) return;
        await assertCriterionManagement(criterion.team_id);
        const { data, error } = await supabaseClient.from('criteria')
            .update({ active: next })
            .eq('id', criterion.id).eq('team_id', criterion.team_id)
            .eq('active', criterion.active).select('id').single();
        if (error) throw error;
        if (!data) throw new Error('Geen criterium bijgewerkt');
        showMessage(`Criterium "${criterion.name}" is ${next ? 'geactiveerd' : 'gedeactiveerd'}.`, 'success');
    } catch (error) {
        console.error('Status wijzigen mislukt:', error);
        showMessage('Statuswijziging kon niet worden bevestigd. Controleer de actuele status.', 'danger');
    } finally {
        statusSaving = false;
        await loadCriteria();
    }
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
    criteriaReady = false;
    syncCriterionTeamActions();
    loadedCriteria = [];
    setCriterionFiltersEnabled(false);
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
        loadedCriteria = criteria;
        criteriaReady = true;
        syncStandardCriteriaButton();
        setCriterionFiltersEnabled(true);
        applyCriterionFilters();
    } catch (error) {
        if (version !== criteriaLoadVersion) return;
        console.error('Criteria laden mislukt:', error);
        showCriteriaState('Criteria konden niet worden geladen', 'Vernieuw de pagina om opnieuw te proberen.');
    }
}


let editingCriterion = null;
let editSaving = false;
let editReady = false;
let editVersion = 0;
const editElement = id => document.getElementById(id);

function editCriterionMessage(text) {
    const alert = document.createElement('div');
    alert.className = 'alert alert-danger';
    alert.setAttribute('role', 'alert');
    alert.textContent = text;
    editElement('editCriterionMessage').replaceChildren(alert);
}

async function criterionHasScores(id) {
    const { count, error } = await supabaseClient.from('evaluation_scores')
        .select('id', { count: 'exact', head: true }).eq('criterion_id', id);
    if (error) throw error;
    if (!Number.isInteger(count) || count < 0) throw new Error('Scoretelling ontbreekt');
    return count > 0;
}

async function openCriterionEditor(criterion) {
    if (editSaving || !criteriaReady || !canManageSelectedCriterionTeam(criterion.team_id)) return;
    const team = availableCriterionTeams.find(t => t.id === criterion.team_id);
    if (!team) return;
    const version = ++editVersion;
    editingCriterion = { ...criterion };
    editReady = false;
    editElement('editCriterionForm').reset();
    editElement('editCriterionMessage').replaceChildren();
    editElement('editCriterionTeam').value = `${team.name} - ${team.season}`;
    editElement('editCriterionName').value = criterion.name;
    editElement('editCriterionCategory').value = criterion.category || '';
    editElement('editCriterionDescription').value = criterion.description || '';
    editElement('editCriterionSortOrder').value = criterion.sort_order;
    editElement('editCriterionActive').checked = criterion.active;
    const history = editElement('editCriterionHistory');
    history.hidden = false;
    history.textContent = 'Historische scores controleren...';
    editElement('saveEditedCriterionButton').disabled = true;
    bootstrap.Modal.getOrCreateInstance(editElement('editCriterionModal')).show();
    try {
        const used = await criterionHasScores(criterion.id);
        if (version !== editVersion) return;
        history.hidden = !used;
        history.textContent = used ? 'Dit criterium heeft historische scores. Wijzig de betekenis niet: maak daarvoor een nieuw criterium aan en deactiveer het oude.' : '';
        editReady = true;
        editElement('saveEditedCriterionButton').disabled = false;
    } catch (error) {
        if (version !== editVersion) return;
        history.hidden = true;
        editCriterionMessage('Historische scores konden niet worden gecontroleerd. Sluit het formulier en probeer opnieuw.');
        console.error(error);
    }
}

function initializeCriterionEditor() {
    const modal = editElement('editCriterionModal');
    const form = editElement('editCriterionForm');
    modal.addEventListener('show.bs.modal', event => {
        if (!editingCriterion || !canManageSelectedCriterionTeam(editingCriterion.team_id)) event.preventDefault();
    });
    modal.addEventListener('hide.bs.modal', event => {
        if (editSaving) event.preventDefault();
        else { ++editVersion; editReady = false; }
    });
    modal.addEventListener('shown.bs.modal', () => editElement('editCriterionName').focus());
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (editSaving || !editReady || !editingCriterion || !canManageSelectedCriterionTeam(editingCriterion.team_id)) return;
        editElement('editCriterionMessage').replaceChildren();
        const original = editingCriterion;
        const name = editElement('editCriterionName').value.trim();
        const category = editElement('editCriterionCategory').value;
        const description = editElement('editCriterionDescription').value.trim();
        const rawOrder = editElement('editCriterionSortOrder').value;
        const sortOrder = Number(rawOrder);
        if (!name || name.length > 100) return editCriterionMessage('Vul een naam van 1 tot 100 tekens in.');
        if (category && !CRITERION_CATEGORIES.includes(category)) return editCriterionMessage('Selecteer een geldige categorie.');
        if (description.length > 1000) return editCriterionMessage('De omschrijving mag maximaal 1000 tekens bevatten.');
        if (!rawOrder.trim() || !Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 2147483647) return editCriterionMessage('Vul een geldig geheel getal vanaf 0 in.');
        const payload = { name, category: category || null, description: description || null, sort_order: sortOrder, active: editElement('editCriterionActive').checked };
        const fields = [...modal.querySelectorAll('input, select, textarea, button')];
        const previous = fields.map(field => field.disabled);
        editSaving = true;
        fields.forEach(field => field.disabled = true);
        try {
            const user = await requireAuth();
            if (!user) return;
            await assertCriterionManagement(original.team_id);
            const used = await criterionHasScores(original.id);
            const contentChanged = ['name', 'category', 'description'].some(key => payload[key] !== original[key]);
            if (used && contentChanged && !window.confirm('Dit criterium heeft historische scores. Bevestig alleen als de betekenis van eerdere beoordelingen gelijk blijft. Doorgaan?')) return;
            const { data, error } = await supabaseClient.from('criteria').update(payload)
                .eq('id', original.id).eq('team_id', original.team_id)
                .select('id').single();
            if (error) throw error;
            if (!data) throw new Error('Geen criterium bijgewerkt');
            editSaving = false;
            bootstrap.Modal.getOrCreateInstance(modal).hide();
            showMessage(`Criterium "${name}" is succesvol gewijzigd.`, 'success');
            await loadCriteria();
        } catch (error) {
            if (error.code === '23505') editCriterionMessage('Er bestaat al een criterium met deze naam binnen dit team.');
            else if (error.code === '42501') editCriterionMessage('Je hebt geen toestemming om dit criterium te wijzigen.');
            else if (['23514', '23502', '23503'].includes(error.code)) editCriterionMessage('De gegevens zijn ongeldig.');
            else editCriterionMessage('Wijzigen kon niet worden bevestigd. Controleer de gegevens en probeer opnieuw.');
            console.error('Criterium wijzigen mislukt:', error);
        } finally {
            editSaving = false;
            fields.forEach((field, index) => field.disabled = previous[index]);
            if (!canManageSelectedCriterionTeam(original.team_id)) editElement('saveEditedCriterionButton').disabled = true;
        }
    });
}


let deletingCriterion = null;
let deleteReady = false;
let deleteBusy = false;
let deleteVersion = 0;
const delEl = id => document.getElementById(id);
function deleteCriterionMessage(message, type) {
    const el = delEl('deleteCriterionMessage');
    el.className = 'alert alert-' + type;
    el.textContent = message;
}
function syncDeleteCriterionButton() {
    delEl('confirmDeleteCriterionButton').disabled = !deleteReady || deleteBusy || !deletingCriterion || !canManageSelectedCriterionTeam(deletingCriterion.team_id) || delEl('deleteCriterionConfirmation').value !== deletingCriterion.name;
}
async function countCriterionScores(id) {
    const {count,error} = await supabaseClient.from('evaluation_scores').select('id',{count:'exact',head:true}).eq('criterion_id',id);
    if (error) throw error;
    if (!Number.isInteger(count) || count < 0) throw new Error('Scoretelling ontbreekt');
    return count;
}
async function openCriterionDeletion(criterion) {
    if (deleteBusy || !criteriaReady || !canManageSelectedCriterionTeam(criterion.team_id)) return;
    const team = availableCriterionTeams.find(t => t.id === criterion.team_id);
    if (!team) return;
    const version = ++deleteVersion;
    deletingCriterion = {...criterion};
    deleteReady = false;
    delEl('deleteCriterionForm').reset();
    delEl('deleteCriterionName').textContent = criterion.name;
    delEl('deleteCriterionTeam').textContent = `${team.name} - ${team.season}`;
    delEl('deleteCriterionCount').textContent = '-';
    delEl('deleteCriterionConfirmArea').hidden = true;
    delEl('deleteCriterionConfirmation').disabled = true;
    deleteCriterionMessage('Historische scores controleren...', 'info');
    syncDeleteCriterionButton();
    bootstrap.Modal.getOrCreateInstance(delEl('deleteCriterionModal')).show();
    try {
        const count = await countCriterionScores(criterion.id);
        if (version !== deleteVersion) return;
        delEl('deleteCriterionCount').textContent = count;
        deleteReady = count === 0;
        delEl('deleteCriterionConfirmArea').hidden = !deleteReady;
        delEl('deleteCriterionConfirmation').disabled = !deleteReady;
        deleteCriterionMessage(deleteReady ? 'Geen zichtbare gekoppelde scores. Verwijderen is mogelijk.' : 'Verwijderen niet toegestaan. Deactiveer dit criterium om historische scores te behouden.', deleteReady ? 'success' : 'danger');
    } catch (error) {
        if (version !== deleteVersion) return;
        console.error('Scorecontrole mislukt:', error);
        deleteCriterionMessage('Veiligheidscontrole mislukt. Verwijderen is geblokkeerd.', 'danger');
    }
    syncDeleteCriterionButton();
}
function initializeCriterionDeletion() {
    const modal = delEl('deleteCriterionModal');
    modal.addEventListener('show.bs.modal', event => {
        if (!deletingCriterion || !canManageSelectedCriterionTeam(deletingCriterion.team_id)) event.preventDefault();
    });
    delEl('deleteCriterionConfirmation').addEventListener('input', syncDeleteCriterionButton);
    modal.addEventListener('hide.bs.modal', event => { if (deleteBusy) event.preventDefault(); });
    modal.addEventListener('hidden.bs.modal', () => { ++deleteVersion; deletingCriterion = null; deleteReady = false; syncDeleteCriterionButton(); });
    delEl('deleteCriterionForm').addEventListener('submit', async event => {
        event.preventDefault();
        if (!deleteReady || deleteBusy || !deletingCriterion || !canManageSelectedCriterionTeam(deletingCriterion.team_id) || delEl('deleteCriterionConfirmation').value !== deletingCriterion.name) return;
        const criterion = {...deletingCriterion};
        deleteBusy = true;
        syncDeleteCriterionButton();
        delEl('deleteCriterionConfirmation').disabled = true;
        let success = false;
        try {
            const user = await requireAuth();
            if (!user) return;
            await assertCriterionManagement(criterion.team_id);
            const count = await countCriterionScores(criterion.id);
            delEl('deleteCriterionCount').textContent = count;
            if (count !== 0) {
                deleteCriterionMessage('Er zijn inmiddels scores gekoppeld. Verwijderen is geblokkeerd.', 'danger');
                return;
            }
            const {data,error} = await supabaseClient.from('criteria').delete().eq('id',criterion.id).eq('team_id',criterion.team_id).eq('name',criterion.name).select('id').single();
            if (error) throw error;
            if (!data || data.id !== criterion.id) throw new Error('Verwijdering niet bevestigd');
            success = true;
        } catch (error) {
            console.error('Criterium verwijderen mislukt:',error);
            deleteCriterionMessage(error.code === '23503' ? 'Historische scores beschermen dit criterium. Deactiveer het in plaats daarvan.' : 'Verwijdering niet bevestigd. Sluit het venster en controleer het overzicht.', 'danger');
        } finally {
            deleteBusy = false;
            deleteReady = false;
            syncDeleteCriterionButton();
            if (success) {
                bootstrap.Modal.getOrCreateInstance(modal).hide();
                showMessage(`Criterium "${criterion.name}" is verwijderd.`, 'success');
            }
            await loadCriteria();
        }
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    const addButton = document.getElementById('addCriterionButton');
    addButton.disabled = true;
    try {
        const user = await requireAuth();
        if (!user) return;
        initializeCriterionForm();
        initializeCriterionEditor();
        initializeCriterionDeletion();
        initializeCriterionFilters();
        initializeStandardCriteria();
        await loadCriterionTeams();
        const params = new URLSearchParams(location.search);
        const requestedTeam = params.get('team');
        const validTeam = availableCriterionTeams.some(team => team.id === requestedTeam);
        if (validTeam) {
            document.getElementById('teamSelect').value = requestedTeam;
            document.getElementById('criterionTeam').value = canManageCriterionTeam(requestedTeam) ? requestedTeam : '';
            const back = document.getElementById('backLink');
            back.href = 'team.html?id=' + encodeURIComponent(requestedTeam);
            back.textContent = '← Terug naar team';
        } else if (requestedTeam) {
            document.getElementById('teamSelect').value = '';
            document.getElementById('criterionTeam').value = '';
            showMessage('Het gevraagde team is niet beschikbaar.', 'warning');
        }
        await loadCriteria();
        if (validTeam && params.get('add') === '1') {
            params.delete('add');
            history.replaceState(null, '', location.pathname + '?' + params.toString());
            if (canManageCriterionTeam(requestedTeam)) {
                bootstrap.Modal.getOrCreateInstance(document.getElementById('addCriterionModal')).show();
            } else {
                showMessage('Je hebt geen beheerrechten om criteria toe te voegen aan dit team.', 'warning');
            }
        }
        console.info('Criteriabeheer: initialisatie voltooid.');
    } catch (error) {
        availableCriterionTeams = [];
        criterionTeamRoles.clear();
        addButton.disabled = true;
        addButton.hidden = true;
        syncStandardCriteriaButton();
        document.getElementById('teamSelect').disabled = true;
        document.getElementById('criterionTeam').disabled = true;
        console.error('Criteriabeheer: initialisatie mislukt.', error);
        showMessage('Criteriabeheer kon niet worden geïnitialiseerd.', 'danger');
    }
});

const STANDARD_CRITERIA = [
    ['Techniek', 'Dribbelen'], ['Techniek', 'Passing'],
    ['Techniek', 'Aanname'], ['Techniek', 'Schieten'],
    ['Tactiek', 'Kennis (Algemeen)'], ['Tactiek', 'Positie'],
    ['Tactiek', 'Linie'], ['Tactiek', 'Samenspel'],
    ['Gedrag', 'Aanwezigheid'], ['Gedrag', 'Aandacht in training/wedstrijd'],
    ['Gedrag', 'Team beïnvloeden'], ['Gedrag', 'Coaching']
];
let standardCriteriaSaving = false;
function syncStandardCriteriaButton() {
    const button = document.getElementById('addStandardCriteriaButton');
    if (!button) return;
    const allowed = canManageSelectedCriterionTeam();
    button.hidden = !allowed;
    button.disabled = !allowed || standardCriteriaSaving || !criteriaReady;
}
function initializeStandardCriteria() {
    document.getElementById('addStandardCriteriaButton').addEventListener('click', async () => {
        const teamId = document.getElementById('teamSelect').value;
        const team = availableCriterionTeams.find(t => t.id === teamId);
        if (!team || !criteriaReady || standardCriteriaSaving || !canManageSelectedCriterionTeam(teamId)) return;
        const normalize = name => name.trim().toLowerCase();
        const existing = new Set(loadedCriteria.map(c => normalize(c.name)));
        const missing = STANDARD_CRITERIA.map(([category, name], i) => ({
            team_id: teamId, category, name, sort_order: i + 1, active: true
        })).filter(c => !existing.has(normalize(c.name)));
        if (!missing.length) {
            showMessage('Alle twaalf standaardcriteria zijn al aanwezig.', 'info');
            return;
        }
        if (!window.confirm(`${missing.length} ontbrekende standaardcriteria toevoegen aan ${team.name}? Bestaande criteria blijven ongewijzigd.`)) return;
        standardCriteriaSaving = true;
        syncStandardCriteriaButton();
        try {
            if (!await requireAuth()) return;
            await assertCriterionManagement(teamId);
            const { error } = await supabaseClient.from('criteria').insert(missing);
            if (error) throw error;
            showMessage(`${missing.length} standaardcriteria toegevoegd aan ${team.name}.`, 'success');
        } catch (error) {
            console.error('Standaardcriteria toevoegen mislukt:', error);
            showMessage(error.code === '23505' ? 'Criteria zijn intussen gewijzigd. Controleer de vernieuwde lijst en probeer opnieuw.' : 'Standaardcriteria konden niet worden toegevoegd.', 'danger');
        } finally {
            standardCriteriaSaving = false;
            await loadCriteria();
            syncStandardCriteriaButton();
        }
    });
}
