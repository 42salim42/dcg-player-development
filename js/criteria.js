'use strict';

// DCG Player Development - Criteriabeheer
const CRITERION_CATEGORIES = ['Techniek', 'Tactiek', 'Fysiek', 'Mentaal', 'Overig'];
let availableCriterionTeams = [];

function initializeCriterionForm() {
    const modal = document.getElementById('addCriterionModal');
    const form = document.getElementById('addCriterionForm');
    const saveButton = document.getElementById('saveCriterionButton');
    const message = document.getElementById('addCriterionMessage');

    saveButton.disabled = true;
    modal.addEventListener('show.bs.modal', () => {
        form.reset();
        message.replaceChildren();
        document.getElementById('criterionSortOrder').value = '0';
        document.getElementById('criterionActive').checked = true;
        saveButton.disabled = true;
    });
    modal.addEventListener('shown.bs.modal', () => {
        document.getElementById('criterionName').focus();
    });
    form.addEventListener('submit', event => {
        event.preventDefault();
    });
}

document.addEventListener('DOMContentLoaded', () => {
    try {
        initializeCriterionForm();
        console.info('Criteriabeheer: initialisatie voltooid.');
    } catch (error) {
        document.getElementById('addCriterionButton').disabled = true;
        console.error('Criteriabeheer: initialisatie mislukt.', error);
        showMessage('Criteriabeheer kon niet worden geïnitialiseerd.', 'danger');
    }
});
