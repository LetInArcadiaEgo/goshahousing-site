(() => {
  const path = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
  const STYLE_ID = 'local-clone-layout-overrides';

  function onReady(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn, { once: true });
    } else {
      fn();
    }
  }

  function normalizeText(value) {
    return (value || '').replace(/\s+/g, ' ').trim();
  }

  function toAbsoluteUrl(value) {
    if (!value) {
      return null;
    }

    try {
      return new URL(String(value), window.location.origin);
    } catch {
      return null;
    }
  }

  function isExternalUrl(value) {
    const parsed = toAbsoluteUrl(value);
    if (!parsed) {
      return false;
    }
    return parsed.origin !== window.location.origin;
  }

  function installNetworkGuards() {
    window.Static = window.Static || {};

    if (typeof window.Typekit === 'undefined') {
      window.Typekit = { load: () => {} };
    }

    if (typeof window.grecaptcha === 'undefined') {
      const grecaptchaStub = {
        ready: (callback) => {
          if (typeof callback === 'function') {
            callback();
          }
        },
        execute: () => Promise.resolve('local-disabled')
      };

      grecaptchaStub.enterprise = {
        ready: grecaptchaStub.ready,
        execute: grecaptchaStub.execute
      };

      window.grecaptcha = grecaptchaStub;
    }

    if (typeof window.fetch === 'function') {
      const nativeFetch = window.fetch.bind(window);
      window.fetch = (resource, init) => {
        const url = typeof resource === 'string' ? resource : resource && resource.url;
        if (isExternalUrl(url)) {
          return Promise.resolve(new Response('', { status: 204, statusText: 'Blocked in local clone' }));
        }
        return nativeFetch(resource, init);
      };
    }

    if (typeof window.XMLHttpRequest === 'function') {
      const nativeOpen = window.XMLHttpRequest.prototype.open;
      window.XMLHttpRequest.prototype.open = function patchedOpen(method, url, ...rest) {
        if (isExternalUrl(url)) {
          return nativeOpen.call(this, method, '/404?blocked=1', ...rest);
        }
        return nativeOpen.call(this, method, url, ...rest);
      };
    }

    if (navigator && typeof navigator.sendBeacon === 'function') {
      const nativeSendBeacon = navigator.sendBeacon.bind(navigator);
      navigator.sendBeacon = (url, data) => {
        if (isExternalUrl(url)) {
          return true;
        }
        return nativeSendBeacon(url, data);
      };
    }

    if (typeof window.WebSocket === 'function') {
      const NativeWebSocket = window.WebSocket;
      const WrappedWebSocket = function wrappedWebSocket(url, protocols) {
        if (isExternalUrl(url)) {
          throw new Error('Blocked external WebSocket in local clone');
        }

        if (typeof protocols === 'undefined') {
          return new NativeWebSocket(url);
        }

        return new NativeWebSocket(url, protocols);
      };

      WrappedWebSocket.prototype = NativeWebSocket.prototype;
      window.WebSocket = WrappedWebSocket;
    }

    if (typeof window.EventSource === 'function') {
      const NativeEventSource = window.EventSource;
      const WrappedEventSource = function wrappedEventSource(url, config) {
        if (isExternalUrl(url)) {
          throw new Error('Blocked external EventSource in local clone');
        }

        if (typeof config === 'undefined') {
          return new NativeEventSource(url);
        }

        return new NativeEventSource(url, config);
      };

      WrappedEventSource.prototype = NativeEventSource.prototype;
      window.EventSource = WrappedEventSource;
    }
  }

  function injectLayoutStyles() {
    if (document.getElementById(STYLE_ID)) {
      return;
    }

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      /* Keep header in normal flow so hero/first section content never hides behind it. */
      #header {
        position: relative !important;
        top: auto !important;
        right: auto !important;
        left: auto !important;
      }

      #header .header-announcement-bar-wrapper {
        padding-top: clamp(16px, 2.2vw, 30px) !important;
        padding-bottom: clamp(16px, 2.2vw, 30px) !important;
      }

      /* Typekit families are partially unavailable in the static clone. Use local vendored Poppins consistently. */
      :root {
        --heading-font-font-family: "Poppins";
        --heading-font-font-style: normal;
        --heading-font-font-weight: 500;
        --body-font-font-family: "Poppins";
      }

      h1, h2, h3, h4, h5, h6 {
        font-family: "Poppins", "Helvetica Neue", Helvetica, Arial, sans-serif !important;
        line-height: 1.2 !important;
      }

      /* Footer: tighten layout but keep comfortable breathing room */
      #footer-sections .page-section {
        min-height: auto !important;
      }

      #footer-sections .content-wrapper {
        padding-top: clamp(20px, 3vw, 36px) !important;
        padding-bottom: clamp(20px, 3vw, 36px) !important;
        padding-left: clamp(18px, 3vw, 44px) !important;
        padding-right: clamp(18px, 3vw, 44px) !important;
      }

      #footer-sections .fluid-engine {
        display: grid !important;
        grid-template-columns: repeat(12, minmax(0, 1fr)) !important;
        grid-template-rows: auto !important;
        gap: 10px 20px !important;
        align-items: start !important;
      }

      #footer-sections .fluid-engine .fe-block {
        grid-area: auto !important;
        position: static !important;
        top: auto !important;
      }

      #footer-sections .fluid-engine .fe-block:nth-child(1) {
        grid-column: 1 / span 3 !important;
      }

      #footer-sections .fluid-engine .fe-block:nth-child(2) {
        grid-column: 1 / span 6 !important;
      }

      #footer-sections .fluid-engine .fe-block:nth-child(3) {
        grid-column: 7 / span 6 !important;
      }

      #footer-sections .sqs-html-content p {
        margin: 0 !important;
        line-height: 1.45 !important;
      }

      #footer-sections .fluid-engine .sqs-html-content p {
        color: rgba(15, 23, 42, 0.9) !important;
      }

      #footer-sections img {
        max-height: 40px !important;
        width: auto !important;
      }

      #footer-sections .fluid-engine .fe-block:nth-child(1) img {
        max-height: 46px !important;
      }

      @media (max-width: 1024px) {
        #footer-sections .content-wrapper {
          padding-top: clamp(24px, 6vw, 38px) !important;
          padding-bottom: clamp(24px, 7vw, 42px) !important;
          padding-left: clamp(16px, 4vw, 24px) !important;
          padding-right: clamp(16px, 4vw, 24px) !important;
        }

        #footer-sections .fluid-engine {
          grid-template-columns: 1fr !important;
          gap: clamp(10px, 2.8vw, 16px) !important;
          max-width: min(440px, 100%);
          margin: 0 auto;
          justify-items: center;
        }

        #footer-sections .fluid-engine .fe-block {
          grid-column: 1 / -1 !important;
          width: 100%;
          max-width: 34rem;
          text-align: center;
        }

        #footer-sections .fluid-engine .fe-block:nth-child(1) {
          justify-self: center;
          margin-bottom: clamp(2px, 1vw, 8px);
        }

        #footer-sections .fluid-engine .fe-block:nth-child(2),
        #footer-sections .fluid-engine .fe-block:nth-child(3) {
          position: static !important;
          padding: 0;
          border: 0;
          border-radius: 0;
          background: transparent;
          box-shadow: none;
          text-align: center;
        }

        #footer-sections .fluid-engine .fe-block:nth-child(3) {
          margin-top: clamp(4px, 1.2vw, 10px);
          padding-top: 0;
          border-top: 0;
        }

        #footer-sections .fluid-engine .sqs-html-content p {
          font-size: clamp(0.94rem, 1.7vw, 1rem);
          line-height: 1.6 !important;
        }
      }

      .header-menu {
        opacity: 0;
        visibility: hidden;
        pointer-events: none;
        transition: opacity 180ms ease;
      }

      body.local-menu-open {
        overflow: hidden;
      }

      body.local-menu-open .header-menu {
        opacity: 1;
        visibility: visible;
        pointer-events: auto;
      }

      .local-contact-form {
        display: grid;
        gap: 12px;
        max-width: 620px;
      }

      .local-contact-form label {
        display: grid;
        gap: 6px;
        font-size: 0.92rem;
      }

      .local-contact-form input,
      .local-contact-form textarea {
        width: 100%;
        box-sizing: border-box;
        border: 1px solid rgba(0, 0, 0, 0.24);
        border-radius: 6px;
        padding: 11px 12px;
        font: inherit;
        background: #fff;
        color: #111;
      }

      .local-contact-form textarea {
        min-height: 120px;
        resize: vertical;
      }

      .local-contact-form button {
        width: fit-content;
        border: 0;
        border-radius: 6px;
        background: #111;
        color: #fff;
        padding: 10px 18px;
        font: inherit;
        cursor: pointer;
      }

      .local-clone-form-message {
        margin-top: 12px;
        font-weight: 600;
      }

      .local-search-form {
        display: flex;
        gap: 10px;
        max-width: 560px;
      }

      .local-search-form input {
        flex: 1;
        min-width: 0;
        border: 1px solid rgba(0, 0, 0, 0.24);
        border-radius: 6px;
        padding: 10px 12px;
        font: inherit;
      }

      .local-search-form button {
        border: 0;
        border-radius: 6px;
        background: #111;
        color: #fff;
        padding: 10px 14px;
        font: inherit;
        cursor: pointer;
      }

      /* Team page: card-based layout with balanced spacing */
      .local-team-page [data-local-team-source="true"] {
        display: none !important;
      }

      .local-team-page [data-local-team-cards="true"] {
        width: min(1240px, 100%);
        margin: 0 auto;
        padding: clamp(12px, 1.8vw, 24px) 0;
      }

      .local-team-page .local-team-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: clamp(16px, 2.2vw, 26px);
        align-items: stretch;
      }

      .local-team-page .local-team-card {
        background: #fafafa;
        border: 1px solid rgba(0, 0, 0, 0.08);
        border-radius: 16px;
        padding: 22px;
        box-shadow: 0 8px 22px rgba(0, 0, 0, 0.08);
        display: flex;
        flex-direction: column;
      }

      @media (min-width: 900px) {
        .local-team-page .local-team-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          column-gap: clamp(20px, 2.4vw, 34px);
          row-gap: clamp(22px, 2.4vw, 34px);
        }
      }

      .local-team-page .local-team-photo-wrap {
        width: 104px;
        height: 104px;
        margin: 0 auto 14px;
        border-radius: 999px;
        overflow: hidden;
        border: 3px solid #ffffff;
        background: #ececec;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.14);
      }

      .local-team-page .local-team-photo {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }

      .local-team-page .local-team-name {
        margin: 0;
        text-align: center;
        font-size: 1.02rem;
        line-height: 1.3;
        font-weight: 700;
      }

      .local-team-page .local-team-role {
        margin: 6px 0 0;
        text-align: center;
        font-size: 0.78rem;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: #555;
        font-weight: 600;
      }

      .local-team-page .local-team-bio {
        margin: 14px 0 0;
        font-size: 0.9rem;
        line-height: 1.55;
        color: #1f1f1f;
      }

      @media (max-width: 767px) {
        .local-team-page [data-local-team-cards="true"] {
          padding: 10px clamp(10px, 4.6vw, 18px) 0;
        }

        .local-team-page .local-team-grid {
          gap: clamp(18px, 5vw, 26px);
        }

        .local-team-page .local-team-card {
          padding: 24px clamp(20px, 5.8vw, 30px) 26px;
          border-radius: 22px;
        }

        .local-team-page .local-team-bio {
          margin: 16px auto 0;
          max-width: 36ch;
          font-size: 0.96rem;
          line-height: 1.72;
        }
      }

      .local-team-page [data-local-footer-brand="true"] {
        margin: clamp(12px, 3vw, 24px) auto clamp(8px, 2.6vw, 18px);
        width: fit-content;
        padding: 10px 14px;
        border-radius: 999px;
        border: 1px solid rgba(0, 0, 0, 0.08);
        background: rgba(255, 255, 255, 0.72);
      }

      .local-team-page [data-local-footer-brand="true"] img {
        display: block;
        width: clamp(92px, 23vw, 136px);
        height: auto;
      }
    `;

    document.head.appendChild(style);
  }

  function setupMenuToggle() {
    const menu = document.querySelector('.header-menu');
    const buttons = Array.from(document.querySelectorAll('.header-burger-btn'));

    if (!menu || buttons.length === 0) {
      return;
    }

    const setOpen = (open) => {
      document.body.classList.toggle('local-menu-open', open);
      buttons.forEach((button) => {
        button.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    };

    setOpen(false);

    buttons.forEach((button) => {
      button.addEventListener('click', (event) => {
        event.preventDefault();
        setOpen(!document.body.classList.contains('local-menu-open'));
      });
    });

    menu.addEventListener('click', (event) => {
      const target = event.target;
      if (target instanceof Element && target.closest('a[href]')) {
        setOpen(false);
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    });
  }

  function setupCartDeprecation() {
    const cartLinks = document.querySelectorAll('a[href="/cart"], a[href="/cart/"]');
    cartLinks.forEach((link) => {
      link.setAttribute('href', '/404');
      link.setAttribute('data-local-cart-disabled', 'true');
      link.setAttribute('aria-disabled', 'true');
    });

    const floatingCart = document.getElementById('floatingCart');
    if (floatingCart) {
      floatingCart.remove();
    }

    if (path === '/cart') {
      window.location.replace('/404');
    }
  }

  function buildLocalContactForm() {
    const form = document.createElement('form');
    form.className = 'local-contact-form';
    form.setAttribute('data-local-contact-form', 'true');
    form.noValidate = true;
    form.innerHTML = `
      <label>Name
        <input type="text" name="name" autocomplete="name" required>
      </label>
      <label>Email
        <input type="email" name="email" autocomplete="email" required>
      </label>
      <label>Phone
        <input type="tel" name="phone" autocomplete="tel">
      </label>
      <label>Message
        <textarea name="message"></textarea>
      </label>
      <button type="submit">Submit</button>
    `;
    return form;
  }

  function setupContactStub() {
    if (path !== '/contact') {
      return;
    }

    const wrapper = document.querySelector('.form-wrapper') || document.querySelector('[data-sqsp-block="form"] .sqs-block-content');
    if (!wrapper) {
      return;
    }

    let form = wrapper.querySelector('form');
    if (!form) {
      form = buildLocalContactForm();
      wrapper.innerHTML = '';
      wrapper.appendChild(form);
    }

    if (form.hasAttribute('data-local-submit-bound')) {
      return;
    }

    form.setAttribute('data-local-submit-bound', 'true');

    form.addEventListener('submit', (event) => {
      event.preventDefault();

      let banner = wrapper.querySelector('[data-local-clone-form-message]');
      if (!banner) {
        banner = document.createElement('div');
        banner.setAttribute('data-local-clone-form-message', 'true');
        banner.className = 'local-clone-form-message';
        wrapper.appendChild(banner);
      }

      banner.textContent = 'Thank you! Your message was captured locally.';
      form.reset();
    });
  }

  function ensureSearchForm() {
    const searchInputContainer = document.querySelector('.sqs-search-page-input');
    if (!searchInputContainer) {
      return null;
    }

    let form = searchInputContainer.querySelector('form');
    if (!form) {
      form = document.createElement('form');
      form.className = 'local-search-form';
      form.setAttribute('role', 'search');
      form.innerHTML = `
        <input class="search-input" type="search" name="q" placeholder="Search" aria-label="Search">
        <button type="submit">Search</button>
      `;
      searchInputContainer.innerHTML = '';
      searchInputContainer.appendChild(form);
    }

    return form;
  }

  function setupSearchStub() {
    if (path !== '/search') {
      return;
    }

    const form = ensureSearchForm();
    const input = form && form.querySelector('.search-input');

    const renderEmpty = () => {
      const output = document.querySelector('.sqs-search-page-output');
      const list = document.querySelector('.sqs-search-container-list');
      const notice = document.querySelector('.sqs-search-page-notice');

      if (output) {
        output.classList.remove('hide');
        output.style.opacity = '1';
      }

      if (list) {
        list.innerHTML = '';
      }

      if (notice) {
        notice.classList.remove('hide');
        notice.textContent = 'Search is disabled in this static clone. No results found.';
      }
    };

    const query = new URLSearchParams(window.location.search).get('q') || '';
    if (input && query) {
      input.value = query;
    }

    renderEmpty();

    if (!form || form.hasAttribute('data-local-search-bound')) {
      return;
    }

    form.setAttribute('data-local-search-bound', 'true');
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const nextQuery = input && input.value ? `?q=${encodeURIComponent(input.value)}` : '';
      window.history.replaceState({}, '', `/search${nextQuery}`);
      renderEmpty();
    });
  }

  function splitNameAndRole(text) {
    const parts = text.split('//');
    if (parts.length < 2) {
      return { name: normalizeText(text), role: '' };
    }

    return {
      name: normalizeText(parts[0]),
      role: normalizeText(parts.slice(1).join('//'))
    };
  }

  function getClosestFeBlock(element) {
    return element ? element.closest('.fe-block') : null;
  }

  function getPreviousImage(feBlock) {
    let cursor = feBlock;
    while (cursor && cursor.previousElementSibling) {
      cursor = cursor.previousElementSibling;
      const image = cursor.querySelector('[data-sqsp-block="image"] img');
      if (image) {
        return (
          image.getAttribute('src') ||
          image.getAttribute('data-src') ||
          image.getAttribute('data-image') ||
          ''
        );
      }
    }
    return '';
  }

  function getNextBio(feBlock) {
    let cursor = feBlock;
    while (cursor && cursor.nextElementSibling) {
      cursor = cursor.nextElementSibling;

      const heading = cursor.querySelector('.sqs-html-content h4');
      if (heading && normalizeText(heading.textContent).includes('//')) {
        break;
      }

      const paragraph = cursor.querySelector('.sqs-html-content p');
      if (paragraph) {
        return normalizeText(paragraph.textContent);
      }
    }

    return '';
  }

  function buildTeamCard(member) {
    const card = document.createElement('article');
    card.className = 'local-team-card';

    const imageWrap = document.createElement('div');
    imageWrap.className = 'local-team-photo-wrap';

    if (member.image) {
      const image = document.createElement('img');
      image.className = 'local-team-photo';
      image.src = member.image;
      image.alt = member.name;
      image.loading = 'lazy';
      image.decoding = 'async';
      imageWrap.appendChild(image);
    }

    const name = document.createElement('h3');
    name.className = 'local-team-name';
    name.textContent = member.name;

    const role = document.createElement('p');
    role.className = 'local-team-role';
    role.textContent = member.role;

    const bio = document.createElement('p');
    bio.className = 'local-team-bio';
    bio.textContent = member.bio;

    card.appendChild(imageWrap);
    card.appendChild(name);
    card.appendChild(role);
    if (member.bio) {
      card.appendChild(bio);
    }

    return card;
  }

  function setupTeamCards() {
    if (path !== '/our-team') {
      return;
    }

    document.documentElement.classList.add('local-team-page');

    const section =
      document.querySelector('main #sections section[data-section-id="671f712e1fbe0d7001c7d7df"]') ||
      document.querySelector('main #sections section');
    if (!section || section.querySelector('[data-local-team-cards="true"]')) {
      return;
    }

    const sourceEngine = section.querySelector('.fluid-engine');
    if (!sourceEngine) {
      return;
    }

    const headingNodes = Array.from(sourceEngine.querySelectorAll('.sqs-html-content h4')).filter((heading) =>
      normalizeText(heading.textContent).includes('//')
    );

    const members = headingNodes
      .map((headingNode) => {
        const headingText = normalizeText(headingNode.textContent);
        const { name, role } = splitNameAndRole(headingText);
        const feBlock = getClosestFeBlock(headingNode);
        if (!feBlock || !name) {
          return null;
        }

        return {
          name,
          role,
          bio: getNextBio(feBlock),
          image: getPreviousImage(feBlock)
        };
      })
      .filter(Boolean);

    if (members.length === 0) {
      return;
    }

    const wrapper = document.createElement('div');
    wrapper.setAttribute('data-local-team-cards', 'true');

    const grid = document.createElement('div');
    grid.className = 'local-team-grid';

    members.forEach((member) => {
      grid.appendChild(buildTeamCard(member));
    });

    wrapper.appendChild(grid);

    sourceEngine.setAttribute('data-local-team-source', 'true');
    sourceEngine.insertAdjacentElement('afterend', wrapper);
  }

  function setupFooterBrandAccent() {
    if (path !== '/our-team') {
      return;
    }

    const footer = document.getElementById('footer-sections');
    if (!footer || footer.querySelector('[data-local-footer-brand="true"]')) {
      return;
    }

    const sourceLogo = footer.querySelector('.fluid-engine [data-sqsp-block="image"] img');
    if (!sourceLogo) {
      return;
    }

    const source =
      sourceLogo.getAttribute('src') ||
      sourceLogo.getAttribute('data-src') ||
      sourceLogo.getAttribute('data-image');
    if (!source) {
      return;
    }

    const accent = document.createElement('div');
    accent.setAttribute('data-local-footer-brand', 'true');

    const image = document.createElement('img');
    image.src = source;
    image.alt = 'Gosha Housing';
    image.loading = 'lazy';
    image.decoding = 'async';

    accent.appendChild(image);
    footer.appendChild(accent);
  }

  installNetworkGuards();

  onReady(() => {
    injectLayoutStyles();
    setupMenuToggle();
    setupCartDeprecation();
    setupContactStub();
    setupSearchStub();
    setupTeamCards();
    setupFooterBrandAccent();
  });
})();
