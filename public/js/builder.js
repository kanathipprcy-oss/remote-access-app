/* Form Builder JS */

let fields  = [];
let editIdx = null;
let sortable;

function initBuilder(initialFields) {
  fields = initialFields || [];
  renderFields();

  const list = document.getElementById('fieldsList');
  sortable = new Sortable(list, {
    animation: 150,
    handle:    '.field-drag',
    onEnd: function(evt) {
      const moved = fields.splice(evt.oldIndex, 1)[0];
      fields.splice(evt.newIndex, 0, moved);
      renderFields();
    }
  });
}

function genId() {
  return 'f_' + Math.random().toString(36).substr(2, 8);
}

function addField(type) {
  const f = {
    id:          genId(),
    type:        type || 'text',
    label:       '',
    label_th:    '',
    placeholder: '',
    required:    false,
    options:     []
  };
  fields.push(f);
  renderFields();
  openEdit(fields.length - 1);
}

function renderFields() {
  const list   = document.getElementById('fieldsList');
  const empty  = document.getElementById('emptyState');
  const hidden = document.getElementById('fieldsJson');

  hidden.value = JSON.stringify(fields);

  if (fields.length === 0) {
    list.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';

  list.innerHTML = fields.map((f, i) => `
    <div class="field-item" data-index="${i}">
      <div class="field-drag"><i class="fas fa-grip-vertical"></i></div>
      <div class="field-item-info">
        <div class="field-item-label">
          ${f.label_th || f.label || '<span class="text-muted fst-italic">Untitled field</span>'}
        </div>
        <div class="field-item-sublabel">
          ${f.label_th && f.label ? f.label : ''}
          ${f.placeholder ? ' · ' + f.placeholder : ''}
        </div>
      </div>
      <span class="field-item-type">${f.type}</span>
      ${f.required ? '<span class="field-item-required">Required</span>' : ''}
      <div class="field-item-actions">
        <button type="button" class="btn btn-xs btn-outline-primary" onclick="openEdit(${i})" title="Edit">
          <i class="fas fa-pen"></i>
        </button>
        <button type="button" class="btn btn-xs btn-outline-danger" onclick="deleteField(${i})" title="Delete">
          <i class="fas fa-trash"></i>
        </button>
      </div>
    </div>
  `).join('');

  // Re-init sortable after DOM update
  if (sortable) { sortable.destroy(); }
  const newList = document.getElementById('fieldsList');
  sortable = new Sortable(newList, {
    animation: 150,
    handle:    '.field-drag',
    onEnd: function(evt) {
      const moved = fields.splice(evt.oldIndex, 1)[0];
      fields.splice(evt.newIndex, 0, moved);
      renderFields();
    }
  });
}

function openEdit(idx) {
  editIdx = idx;
  const f = fields[idx];

  document.getElementById('editFieldId').value      = f.id;
  document.getElementById('editLabelTh').value      = f.label_th || '';
  document.getElementById('editLabel').value        = f.label || '';
  document.getElementById('editType').value         = f.type || 'text';
  document.getElementById('editPlaceholder').value  = f.placeholder || '';
  document.getElementById('editRequired').checked   = !!f.required;
  document.getElementById('editOptions').value      = (f.options || []).join('\n');

  handleTypeChange();

  const modal = new bootstrap.Modal(document.getElementById('editFieldModal'));
  modal.show();
}

function handleTypeChange() {
  const type   = document.getElementById('editType').value;
  const optRow = document.getElementById('optionsRow');
  optRow.style.display = type === 'select' ? 'block' : 'none';
}

function saveField() {
  if (editIdx === null) return;

  const labelTh = document.getElementById('editLabelTh').value.trim();
  const label   = document.getElementById('editLabel').value.trim();
  if (!labelTh && !label) {
    alert('กรุณากรอกชื่อ field / Please enter a field label.');
    return;
  }

  const optText = document.getElementById('editOptions').value;
  const options = optText.split('\n').map(o => o.trim()).filter(Boolean);

  fields[editIdx] = {
    ...fields[editIdx],
    label_th:    labelTh,
    label:       label || labelTh,
    type:        document.getElementById('editType').value,
    placeholder: document.getElementById('editPlaceholder').value.trim(),
    required:    document.getElementById('editRequired').checked,
    options:     options
  };

  renderFields();
  bootstrap.Modal.getInstance(document.getElementById('editFieldModal')).hide();
  editIdx = null;
}

function deleteField(idx) {
  if (!confirm('Delete this field?')) return;
  fields.splice(idx, 1);
  renderFields();
}

function deleteCurrentField() {
  if (editIdx === null) return;
  if (!confirm('Delete this field?')) return;
  fields.splice(editIdx, 1);
  renderFields();
  bootstrap.Modal.getInstance(document.getElementById('editFieldModal')).hide();
  editIdx = null;
}

function previewForm() {
  window.open('/', '_blank');
}
