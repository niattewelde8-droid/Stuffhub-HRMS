document.addEventListener('DOMContentLoaded', () => {
  const drawer = document.querySelector('.sidebar');
  const drawerToggle = document.querySelector('.drawer-toggle');
  const scrim = document.querySelector('[data-drawer-close]');
  const setDrawer = (open) => {
    if (!drawer || !drawerToggle) return;
    drawer.classList.toggle('open', open);
    drawerToggle.setAttribute('aria-expanded', String(open));
    if (scrim) scrim.classList.toggle('visible', open);
  };
  if (drawerToggle) drawerToggle.addEventListener('click', () => setDrawer(!drawer.classList.contains('open')));
  if (scrim) scrim.addEventListener('click', () => setDrawer(false));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setDrawer(false);
  });

  document.querySelectorAll('[data-password-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.passwordToggle);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.setAttribute('aria-pressed', String(show));
      button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      const icon = button.querySelector('use');
      if (icon) icon.setAttribute('href', show ? '#i-eye-off' : '#i-eye');
      input.focus();
    });
  });

  document.querySelectorAll('.lamp-control').forEach((lamp) => {
    lamp.addEventListener('click', () => {
      const isOn = lamp.getAttribute('aria-pressed') === 'true';
      lamp.setAttribute('aria-pressed', String(!isOn));
    });
  });

  document.querySelectorAll('.auth-form').forEach((form) => {
    form.addEventListener('submit', () => {
      const button = form.querySelector('[data-loading-text]');
      if (!button) return;
      button.disabled = true;
      const label = button.querySelector('span');
      if (label) label.textContent = button.dataset.loadingText;
    });
  });

  const search = document.querySelector('[data-table-search]');
  const rows = Array.from(document.querySelectorAll('[data-employee-row], [data-admin-row]'));
  const emptyRow = document.querySelector('[data-no-results]');
  let currentStatus = 'all';
  const filterRows = () => {
    if (!rows.length) return;
    const query = search ? search.value.trim().toLocaleLowerCase() : '';
    let visible = 0;
    rows.forEach((row) => {
      const matchesText = (row.dataset.searchText || '').includes(query);
      const matchesStatus = currentStatus === 'all' || row.dataset.status === currentStatus;
      const show = matchesText && matchesStatus;
      row.hidden = !show;
      if (show) visible += 1;
    });
    if (emptyRow) emptyRow.hidden = visible > 0;
  };
  if (search) search.addEventListener('input', filterRows);
  document.querySelectorAll('[data-status-filter]').forEach((chip) => {
    chip.addEventListener('click', () => {
      currentStatus = chip.dataset.statusFilter;
      document.querySelectorAll('[data-status-filter]').forEach((item) => {
        const active = item === chip;
        item.classList.toggle('active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      filterRows();
    });
  });

  const tabs = Array.from(document.querySelectorAll('[data-profile-tab]'));
  const panels = Array.from(document.querySelectorAll('[data-profile-panel]'));
  const activateTab = (id) => {
    tabs.forEach((tab) => {
      const active = tab.dataset.profileTab === id;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    panels.forEach((panel) => { panel.hidden = panel.dataset.profilePanel !== id; });
  };
  if (tabs.length && panels.length) {
    const initial = window.location.hash.slice(1);
    activateTab(panels.some((panel) => panel.dataset.profilePanel === initial) ? initial : 'overview');
    tabs.forEach((tab) => tab.addEventListener('click', (event) => {
      event.preventDefault();
      activateTab(tab.dataset.profileTab);
      window.history.replaceState(null, '', `#${tab.dataset.profileTab}`);
    }));
  }
});
