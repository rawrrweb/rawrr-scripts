
/* Rawrr VIN revision lookup
 * Standalone browser widget
 * Supports inline script placement and attribute-based embedding.
 * Use a classic script, not type="module", for inline placement.
 */

(function () {
  'use strict';

  // ==========================================
  // MODEL AND REVISION DATABASE
  // ==========================================

  // Revision format:
  // [Revision number, Model code, Start year code,
  //  Start serial, End year code, End serial]
  //
  // Both endpoints are inclusive.
  // null, null indicates a current, open-ended revision.

  const MINI_R_REVISIONS = [
    [0, 'PLAB', 'SL', 1,    'SL', 1342],
    [1, 'PLAB', 'SL', 1343, null, null]
  ];

  const MINI_PUP_RANGE = {
    code: 'CLCB',
    yearPlant: 'SL',
    first: 112,
    last: 255
  };

  const MODELS = {
    'mantis-x': {
      name: 'Mantis X',
      codes: ['XLAB', 'XLAD'],
      revisions: [
        [0, 'XLAB', 'RL', 1,    'RL', 685],
        [1, 'XLAB', 'RL', 685,  'SL', 1328],
        [2, 'XLAB', 'SL', 1329, 'SL', 1544],
        [3, 'XLAB', 'SL', 1545, 'SL', 2508],
        [4, 'XLAD', 'SL', 1,    null, null]
      ]
    },

    'mantis-x-pro': {
      name: 'Mantis X Pro',
      codes: ['HLAD'],
      revisions: [
        [0, 'HLAD', 'SL', 1,    'SL', 1334],
        [1, 'HLAD', 'SL', 1335, 'TL', 289],
        [2, 'HLAD', 'TL', 290,  null, null]
      ]
    },

    'mini-r': {
      name: 'Mantis Mini R',
      codes: ['PLAB'],
      revisions: MINI_R_REVISIONS
    },

    'mini-r17': {
      name: 'Mantis Mini R17',
      codes: ['PLAB'],
      revisions: MINI_R_REVISIONS
    },

    'mini-48v': {
      name: 'Mantis Mini (48V)',
      codes: ['CLCB'],
      revisions: []
    },

    'mini-pup': {
      name: 'Mantis Mini Pup',
      codes: ['CLCB'],
      revisions: []
    }
  };

  // ==========================================
  // VIN COMPARISON LOGIC
  // ==========================================

  // VIN year-code order for the 2010–2039 cycle.
  const YEAR_ORDER = 'ABCDEFGHJKLMNPRSTVWXY123456789';

  function comparePosition(a, serialA, b, serialB) {
    return (
      YEAR_ORDER.indexOf(a[0]) -
      YEAR_ORDER.indexOf(b[0])
    ) || serialA - serialB;
  }

  function matchesRevision(vin, row) {
    const [, code, start, first, end, last] = row;

    // Verify model code and manufacturing plant.
    if (
      vin.code !== code ||
      vin.yearPlant[1] !== start[1]
    ) {
      return false;
    }

    // Verify start boundary.
    if (
      comparePosition(
        vin.yearPlant,
        vin.serial,
        start,
        first
      ) < 0
    ) {
      return false;
    }

    // Verify end boundary, if applicable.
    return (
      (end === null && last === null) ||
      (
        end !== null &&
        last !== null &&
        vin.yearPlant[1] === end[1] &&
        comparePosition(
          vin.yearPlant,
          vin.serial,
          end,
          last
        ) <= 0
      )
    );
  }

  // ==========================================
  // VIN VALIDATION AND REVISION LOOKUP
  // ==========================================

  function evaluate(modelKey, raw) {
    const vin = String(raw)
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '');

    const fail = (reason, message, note) => ({
      status: 'error',
      reason,
      message,
      note
    });

    // Empty VIN.
    if (!vin) {
      return fail(
        'empty',
        'Enter a VIN',
        'Enter the 17-character VIN from the bike frame.'
      );
    }

    // Check whether a motor number was entered.
    if (/60V|72V/.test(vin)) {
      return fail(
        'motor-number',
        'This appears to be a motor number',
        'Enter the VIN from the bike frame, not the number printed on the motor.'
      );
    }

    // Verify Rawrr VIN prefix.
    if (!vin.startsWith('7UVR')) {
      return fail(
        'not-rawrr',
        'This does not appear to be a Rawrr VIN',
        'Rawrr VINs begin with 7UVR. Check the number and try again.'
      );
    }

    // Validate VIN format.
    if (
      !/^[A-HJ-NPR-Z0-9]{17}$/.test(vin) ||
      !/^\d{6}$/.test(vin.slice(-6)) ||
      !YEAR_ORDER.includes(vin[9]) ||
      Number(vin.slice(-6)) < 1
    ) {
      return fail(
        'invalid-format',
        'Invalid VIN format',
        'Check that the VIN contains 17 valid characters and ends in a six-digit serial number.'
      );
    }

    // Verify model selection.
    if (
      !Object.prototype.hasOwnProperty.call(
        MODELS,
        modelKey
      )
    ) {
      return fail(
        'select-model',
        'Select a bike model',
        'Choose the bike you are working on.'
      );
    }

    const model = MODELS[modelKey];

    const parsed = {
      code: vin.slice(4, 8),
      yearPlant: vin.slice(9, 11),
      serial: Number(vin.slice(-6))
    };

    // Verify that the VIN matches the selected model.
    if (!model.codes.includes(parsed.code)) {
      const known = Object.values(MODELS).some(
        m => m.codes.includes(parsed.code)
      );

      return known
        ? fail(
            'model-mismatch',
            'VIN does not match the selected bike',
            'Please select the correct bike model and try again.'
          )
        : fail(
            'unknown-code',
            'Unable to verify VIN',
            'Check the VIN and choose the correct bike model. If both are correct, contact Rawrr support.'
          );
    }

    // Distinguish Mini Pup from 48V Mini.
    if (
      modelKey === 'mini-48v' ||
      modelKey === 'mini-pup'
    ) {
      const range = MINI_PUP_RANGE;

      const isPup =
        parsed.code === range.code &&
        parsed.yearPlant === range.yearPlant &&
        parsed.serial >= range.first &&
        parsed.serial <= range.last;

      if ((modelKey === 'mini-pup') !== isPup) {
        return fail(
          'model-mismatch',
          'VIN does not match the selected bike',
          'Please select the correct bike model and try again.'
        );
      }
    }

    // Models without production revisions.
    if (!model.revisions.length) {
      return {
        status: 'no-revisions',
        message: 'No revisions',
        note: 'All ' + model.name + ' model-specific parts fit.',
        modelKey,
        revisionKey: null,
        revisionNumber: null,
        vin
      };
    }

    // Find matching revisions.
    const matches = model.revisions.filter(
      row => matchesRevision(parsed, row)
    );

    // Multiple matching revisions.
    if (matches.length > 1) {
      return fail(
        'overlap',
        'Unable to verify revision',
        'This VIN matches more than one revision (' +
          matches.map(row => 'Rev ' + row[0]).join(' and ') +
          '). Contact Rawrr support to confirm.'
      );
    }

    // No matching revisions.
    if (!matches.length) {
      return fail(
        'no-range',
        'Unable to verify revision',
        'This VIN is outside the defined production ranges. Check the VIN or contact Rawrr support.'
      );
    }

    // Successful revision lookup.
    const row = matches[0];
    const number = row[0];
    const notes = [];

    if (number === 0) {
      notes.push('Original release.');
    }

    if (row[4] === null) {
      notes.push('Current revision (open-ended range).');
    }

    if (
      modelKey === 'mini-r' ||
      modelKey === 'mini-r17'
    ) {
      notes.push(
        'Mini R and Mini R17 share VIN codes; confirm your selected model.'
      );
    }

    return {
      status: 'found',
      message: model.name + ' Rev ' + number,
      note: notes.join(' '),
      modelKey,
      revisionKey: modelKey + '-r' + number,
      revisionNumber: number,
      vin
    };
  }

  // ==========================================
  // WIDGET STYLING
  // ==========================================

  const script = document.currentScript;

  const styles = `
    :host {
      display: block;
      font: inherit;
      color: inherit;
    }

    [data-rawrr-revision-widget] {
      font: inherit;
      color: inherit;
      max-width: 440px;
      display: grid;
      gap: 14px;
    }

    [data-rawrr-revision-widget] * {
      box-sizing: border-box;
    }

    [data-rawrr-revision-widget] h2,
    [data-rawrr-revision-widget] p {
      margin: 0;
    }

    [data-rawrr-revision-widget] h2 {
      font-size: 1.35em;
    }

    [data-rawrr-revision-widget] label {
      display: block;
      font-size: 0.875em;
      font-weight: 600;
    }

    [data-rawrr-revision-widget] input,
    [data-rawrr-revision-widget] select {
      display: block;
      margin-top: 6px;
      width: 100%;
      padding: 15px 20px;
      font: inherit;
      color: inherit;
      background: transparent;
      border: 1px solid #999;
      border-radius: 999px;
    }

    [data-rawrr-revision-widget] select {
      -webkit-appearance: none;
      appearance: none;
      padding-right: 52px;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3 6l5 5 5-5' fill='none' stroke='%23888' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
      background-repeat: no-repeat;
      background-position: right 20px center;
      background-size: 16px 16px;
    }

    @media (forced-colors: active) {
      [data-rawrr-revision-widget] select {
        -webkit-appearance: auto;
        appearance: auto;
        background-image: none;
        padding-right: 20px;
      }
    }

    [data-rawrr-revision-widget] select option {
      color: #181818;
      background: #fff;
    }

    [data-rawrr-revision-widget] input {
      text-transform: uppercase;
      font-family: ui-monospace, monospace;
    }

    [data-rawrr-revision-widget] button {
      font: inherit;
      cursor: pointer;
      padding: 13px 22px;
      border: 1px solid #222;
      border-radius: 999px;
      color: #fff;
      background: #222;
      font-weight: 600;
    }

    [data-rawrr-revision-widget] button[data-reset] {
      color: inherit;
      background: transparent;
      border-color: #999;
    }

    [data-rawrr-revision-widget] [data-actions] {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }

    [data-rawrr-revision-widget] [data-result] {
      border: 1px solid #999;
      border-radius: 24px;
      padding: 20px;
      display: grid;
      gap: 7px;
    }

    [data-rawrr-revision-widget]
    [data-result][data-status="error"] {
      border-color: #b95050;
    }

    [data-rawrr-revision-widget] [data-result-value] {
      font-size: 1.4em;
      font-weight: 700;
    }

    [data-rawrr-revision-widget] [data-result-note] {
      font-size: 0.875em;
    }

    [data-rawrr-revision-widget] [hidden] {
      display: none !important;
    }
  `;

  // ==========================================
  // WIDGET HTML
  // ==========================================

  const markup = `
    <div data-rawrr-revision-widget>

      <h2>Bike revision lookup</h2>

      <label>
        Bike model
        <select data-model></select>
      </label>

      <label>
        VIN
        <input
          data-vin
          type="text"
          placeholder="Enter 17-character VIN"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
        >
      </label>

      <div data-actions>
        <button type="button" data-lookup>
          Find revision
        </button>

        <button type="button" data-reset>
          Reset
        </button>
      </div>

      <div data-result hidden>
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          <p data-result-value></p>
          <p data-result-note></p>
        </div>
      </div>

    </div>
  `;

  // ==========================================
  // WIDGET INITIALIZATION
  // ==========================================

  function mount(host) {
    // Prevent duplicate initialization.
    if (
      host.hasAttribute('data-rawrr-revision-mounted') ||
      host.shadowRoot
    ) {
      return;
    }

    // Isolate widget styles from the surrounding page.
    const shadow = host.attachShadow({
      mode: 'open'
    });

    host.setAttribute(
      'data-rawrr-revision-mounted',
      ''
    );

    host.setAttribute(
      'data-rawrr-revision-widget',
      ''
    );

    // Inject CSS.
    const style = document.createElement('style');
    style.textContent = styles;
    shadow.appendChild(style);

    // Inject HTML.
    const template = document.createElement('template');
    template.innerHTML = markup;

    shadow.appendChild(
      template.content.cloneNode(true)
    );

    const root = shadow.querySelector(
      '[data-rawrr-revision-widget]'
    );

    const model = root.querySelector('[data-model]');
    const input = root.querySelector('[data-vin]');
    const result = root.querySelector('[data-result]');
    const value = root.querySelector('[data-result-value]');
    const note = root.querySelector('[data-result-note]');

    // Populate model dropdown.
    model.add(
      new Option('Select bike model', '')
    );

    for (const [key, item] of Object.entries(MODELS)) {
      model.add(
        new Option(item.name, key)
      );
    }

    function clearResult() {
      result.hidden = true;
      value.textContent = '';
      note.textContent = '';

      delete host.dataset.revision;
      delete host.dataset.revisionNumber;
      delete host.dataset.lookupStatus;
      delete host.dataset.modelKey;
    }

    function lookup() {
      clearResult();

      input.value = input.value
        .trim()
        .toUpperCase()
        .replace(/\s+/g, '');

      const out = evaluate(
        model.value,
        input.value
      );

      result.dataset.status = out.status;
      host.dataset.lookupStatus = out.status;

      value.textContent = out.message;
      note.textContent = out.note || '';
      note.hidden = !out.note;

      result.hidden = false;

      // Successful lookup.
      if (
        out.status === 'found' ||
        out.status === 'no-revisions'
      ) {
        host.dataset.modelKey = out.modelKey;

        if (out.status === 'found') {
          host.dataset.revision = out.revisionKey;

          host.dataset.revisionNumber = String(
            out.revisionNumber
          );
        }

        // Dispatch an event for external integrations.
        host.dispatchEvent(
          new CustomEvent('rawrr:revision-found', {
            bubbles: true,
            detail: {
              status: out.status,
              modelKey: out.modelKey,
              revisionKey: out.revisionKey,
              revisionNumber: out.revisionNumber
            }
          })
        );

      } else if (
        out.reason === 'model-mismatch' ||
        out.reason === 'select-model'
      ) {
        model.focus();
      }
    }

    // Lookup button.
    root.querySelector('[data-lookup]')
      .addEventListener('click', lookup);

    // Reset button.
    root.querySelector('[data-reset]')
      .addEventListener('click', function () {
        model.value = '';
        input.value = '';
        clearResult();
        model.focus();
      });

    // Clear stale results when inputs change.
    input.addEventListener(
      'input',
      clearResult
    );

    model.addEventListener(
      'change',
      clearResult
    );

    // Enter-key support.
    input.addEventListener(
      'keydown',
      function (event) {
        if (
          event.key === 'Enter' &&
          !event.isComposing
        ) {
          event.preventDefault();
          event.stopPropagation();
          lookup();
        }
      }
    );
  }

  // ==========================================
  // EMBED DETECTION
  // ==========================================

  function init() {

    // Method A: Render at the location of the script.
    if (
      script &&
      script.hasAttribute('rawrr-vin-revision') &&
      document.body &&
      document.body.contains(script) &&
      !script.hasAttribute('data-rawrr-revision-mounted')
    ) {
      const host = document.createElement('div');

      script.insertAdjacentElement(
        'beforebegin',
        host
      );

      mount(host);

      script.setAttribute(
        'data-rawrr-revision-mounted',
        ''
      );
    }

    // Method B: Render inside attributed div elements.
    document.querySelectorAll(
      'div[rawrr-vin-revision]'
    ).forEach(mount);
  }

  // Initialize once the DOM is ready.
  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      init,
      { once: true }
    );
  } else {
    init();
  }

})();
