const STORAGE_KEY = "it-asset-inventory-v1";

const seedAssets = [
  {
    id: crypto.randomUUID(),
    serialNumber: "SN-LT-10024",
    deviceType: "Laptop",
    assetTag: "IT-001",
    model: "Dell Latitude 7440",
    assignedTo: "Luan Cao",
    department: "Engineering",
    status: "In Use",
    purchaseDate: "2025-10-02",
    location: "Floor 5",
    notes: "Primary work laptop",
    updatedAt: new Date().toISOString(),
  },
  {
    id: crypto.randomUUID(),
    serialNumber: "SN-MN-78211",
    deviceType: "Monitor",
    assetTag: "IT-014",
    model: "LG UltraFine 27",
    assignedTo: "Design Desk B",
    department: "Design",
    status: "In Storage",
    purchaseDate: "2024-04-17",
    location: "Store Room A",
    notes: "Backup display",
    updatedAt: new Date().toISOString(),
  },
];

const form = document.querySelector("#asset-form");
const inventoryBody = document.querySelector("#inventory-body");
const heroStats = document.querySelector("#hero-stats");
const searchInput = document.querySelector("#search-input");
const typeFilter = document.querySelector("#type-filter");
const statusFilter = document.querySelector("#status-filter");
const resetButton = document.querySelector("#reset-btn");
const clearAllButton = document.querySelector("#clear-all-btn");
const emptyStateTemplate = document.querySelector("#empty-state-template");

let editingId = null;
let assets = loadAssets();

function loadAssets() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seedAssets));
    return seedAssets;
  }

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : seedAssets;
  } catch {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seedAssets));
    return seedAssets;
  }
}

function saveAssets() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(assets));
}

function getFilters() {
  return {
    query: searchInput.value.trim().toLowerCase(),
    type: typeFilter.value,
    status: statusFilter.value,
  };
}

function getFilteredAssets() {
  const { query, type, status } = getFilters();

  return [...assets]
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .filter((asset) => {
      const matchesQuery =
        !query ||
        [
          asset.serialNumber,
          asset.deviceType,
          asset.assetTag,
          asset.model,
          asset.assignedTo,
          asset.department,
          asset.location,
          asset.notes,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query);

      const matchesType = !type || asset.deviceType === type;
      const matchesStatus = !status || asset.status === status;

      return matchesQuery && matchesType && matchesStatus;
    });
}

function renderStats() {
  const inUseCount = assets.filter((asset) => asset.status === "In Use").length;
  const storageCount = assets.filter((asset) => asset.status === "In Storage").length;
  const repairCount = assets.filter((asset) => asset.status === "Repair").length;

  heroStats.innerHTML = `
    <div class="stat-item">
      <strong>${assets.length}</strong>
      <span>Total assets</span>
    </div>
    <div class="stat-item">
      <strong>${inUseCount}</strong>
      <span>Currently in use</span>
    </div>
    <div class="stat-item">
      <strong>${storageCount + repairCount}</strong>
      <span>Need attention or storage</span>
    </div>
  `;
}

function renderTypeFilterOptions() {
  const currentValue = typeFilter.value;
  const types = [...new Set(assets.map((asset) => asset.deviceType).filter(Boolean))].sort();

  typeFilter.innerHTML = '<option value="">All Types</option>';
  types.forEach((type) => {
    const option = document.createElement("option");
    option.value = type;
    option.textContent = type;
    typeFilter.append(option);
  });
  typeFilter.value = currentValue;
}

function renderInventory() {
  const filteredAssets = getFilteredAssets();
  inventoryBody.innerHTML = "";

  if (!filteredAssets.length) {
    inventoryBody.append(emptyStateTemplate.content.cloneNode(true));
    return;
  }

  filteredAssets.forEach((asset) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>
        <strong>${asset.serialNumber}</strong>
        <div>${asset.assetTag || "No tag"}</div>
      </td>
      <td>${asset.deviceType}</td>
      <td>${asset.model || "-"}</td>
      <td>
        <strong>${asset.assignedTo || "Unassigned"}</strong>
        <div>${asset.department || "-"}</div>
      </td>
      <td><span class="status-pill ${statusClassName(asset.status)}">${asset.status}</span></td>
      <td>
        <strong>${asset.location || "-"}</strong>
        <div>${formatDate(asset.purchaseDate)}</div>
      </td>
      <td>
        <div class="table-actions">
          <button class="table-btn" data-action="edit" data-id="${asset.id}">Edit</button>
          <button class="table-btn" data-action="delete" data-id="${asset.id}">Delete</button>
        </div>
      </td>
    `;
    inventoryBody.append(row);
  });
}

function statusClassName(status) {
  return `status-${status.toLowerCase().replace(/\s+/g, "-")}`;
}

function formatDate(dateString) {
  if (!dateString) return "No purchase date";

  const formatted = new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(dateString));

  return `Purchased ${formatted}`;
}

function resetFormState() {
  editingId = null;
  form.reset();
  form.status.value = "In Use";
  resetButton.textContent = "Clear Form";
}

function fillForm(asset) {
  editingId = asset.id;
  Object.entries(asset).forEach(([key, value]) => {
    if (form.elements[key]) {
      form.elements[key].value = value ?? "";
    }
  });
  resetButton.textContent = "Cancel Edit";
  form.scrollIntoView({ behavior: "smooth", block: "start" });
}

function upsertAsset(event) {
  event.preventDefault();

  const formData = new FormData(form);
  const asset = Object.fromEntries(formData.entries());
  const serialKey = asset.serialNumber.trim().toLowerCase();

  const duplicate = assets.find(
    (item) =>
      item.serialNumber.trim().toLowerCase() === serialKey &&
      item.id !== editingId
  );

  if (duplicate) {
    window.alert("An asset with this serial number already exists.");
    return;
  }

  const nextAsset = {
    ...asset,
    id: editingId || crypto.randomUUID(),
    serialNumber: asset.serialNumber.trim(),
    assetTag: asset.assetTag.trim(),
    model: asset.model.trim(),
    assignedTo: asset.assignedTo.trim(),
    department: asset.department.trim(),
    location: asset.location.trim(),
    notes: asset.notes.trim(),
    updatedAt: new Date().toISOString(),
  };

  if (editingId) {
    assets = assets.map((item) => (item.id === editingId ? nextAsset : item));
  } else {
    assets.unshift(nextAsset);
  }

  saveAssets();
  renderApp();
  resetFormState();
}

function handleTableAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const { action, id } = button.dataset;
  const asset = assets.find((item) => item.id === id);
  if (!asset) return;

  if (action === "edit") {
    fillForm(asset);
    return;
  }

  if (action === "delete") {
    const confirmed = window.confirm(
      `Delete asset ${asset.serialNumber}? This only removes it from local browser storage.`
    );

    if (!confirmed) return;

    assets = assets.filter((item) => item.id !== id);
    saveAssets();
    renderApp();
    if (editingId === id) {
      resetFormState();
    }
  }
}

function clearAllAssets() {
  const confirmed = window.confirm(
    "Clear all current inventory data and reset the demo list?"
  );

  if (!confirmed) return;

  assets = [...seedAssets];
  saveAssets();
  renderApp();
  resetFormState();
}

function renderApp() {
  renderStats();
  renderTypeFilterOptions();
  renderInventory();
}

form.addEventListener("submit", upsertAsset);
inventoryBody.addEventListener("click", handleTableAction);
searchInput.addEventListener("input", renderInventory);
typeFilter.addEventListener("change", renderInventory);
statusFilter.addEventListener("change", renderInventory);
resetButton.addEventListener("click", () => {
  if (editingId) {
    resetFormState();
  }
});
clearAllButton.addEventListener("click", clearAllAssets);

resetFormState();
renderApp();
