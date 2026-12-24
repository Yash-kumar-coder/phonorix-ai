// Chrome serializes the injected function without its imports. Identity stays in Chrome.
export async function linkedIn(job, account, phase, verified = false) {
  const wait = () => new Promise((resolve) => setTimeout(resolve, 400));
  const blocked = () =>
    /checkpoint|challenge|captcha/i.test(location.pathname) ||
    document.querySelector(
      'iframe[src*="captcha" i],[id*="captcha" i],.artdeco-inline-feedback--warning,[role="alertdialog"]',
    ) ||
    document
      .querySelector('[role="alert"]')
      ?.innerText.match(
        /warning|restriction|limited|suspend|blocked|verify|challenge/i,
      ) ||
    /temporarily restricted|security check|unusual activity|automated activity|verify your identity|captcha|you.re restricted|reached.*limit|community guidelines violation/i.test(
      job
        ? document.body.innerText
        : document.querySelector("main h1,[role=dialog]")?.innerText || "",
    );
  const loggedOut = () =>
    /^\/(?:authwall|login|signup|uas)(?:\/|$)/i.test(location.pathname) ||
    document.querySelector(
      'form[action*="login"] input[type="password"],input[name="session_password"]',
    );
  const handle = (value) => {
    if (!value) return;
    const url = URL.parse(value, "https://www.linkedin.com");
    if (
      !url ||
      !/^https:\/\/(?:(?:www|[a-z]{2})\.)?linkedin\.com$/.test(url.origin)
    )
      return;
    const slug = url.pathname.match(/^\/in\/([^/]+)\/?$/i)?.[1];
    if (!slug) return;
    try {
      const id = decodeURIComponent(slug).normalize().toLowerCase();
      if (id !== "me" && id.length <= 100 && /^[\p{L}\p{N}_.-]+$/u.test(id))
        return id;
    } catch {
      /* Ignore malformed profile links. */
    }
  };
  const photo = (img) =>
    img?.src?.match(
      /\/(?:media|image(?:\/v2)?)\/([^/]+)\/profile-displayphoto/i,
    )?.[1];
  const nav = () => {
    const links = document.querySelectorAll(
      '.global-nav__me a[href*="/in/"],header nav a[href*="/in/"],nav a[aria-label*="profile" i][href*="/in/"],nav a[data-test-id="profile-link"],header a[aria-label*="profile" i][href*="/in/"],.profile-card-profile-link,.feed-identity-module a[href*="/in/"],.profile-card a[href*="/in/"]',
    );
    return {
      handle: [...links].map((link) => handle(link.href)).find(Boolean),
      member: document
        .querySelector(
          'meta[name="memberId"],meta[name="member-id"],meta[name="li:member_id"]',
        )
        ?.content?.match(/^[1-9]\d*$/)?.[0],
      photo: photo(
        document.querySelector(
          "header img.global-nav__me-photo, .global-nav__me img, button.global-nav__primary-link-me-menu-trigger img, .feed-identity-module img, .profile-card-profile-link img",
        ),
      ),
    };
  };
  // Numeric profile links and vanity names are different namespaces.
  // Only link them when the signed-in profile supplies both.
  const numeric = (value) => /^\d+$/.test(value);
  if (typeof account === "string") account = { photo: account };
  const compare = (current) => {
    if (account?.member && current.member && account.member !== current.member)
      return false;
    const a = account?.handle,
      b = current.handle;
    if (a && b && a === b) return true;
    if (account?.member && account.member === current.member) return true;
    if (a && b && numeric(a) === numeric(b)) return false;
    if (
      (numeric(a) && a === current.member) ||
      (numeric(b) && b === account?.member)
    )
      return true;
    if (a && b && (account.alias === b || current.alias === a)) return true;
    if (account?.photo && account.photo === current.photo) return true;
  };
  const mismatch = (current) =>
    account.handle && current.handle
      ? `Account mismatch. Expected @${account.handle}, detected @${current.handle}`
      : "Account mismatch";
  const unknown = "Identity unverified";
  // This branch runs locally in the worker. Never bind a different account on retry.
  if (phase === "upgrade") {
    const same = compare(verified);
    if (!same) return same === false ? mismatch(verified) : unknown;
    const result = { ...account, partial: false };
    for (const key of ["member", "handle", "photo", "alias"])
      if (verified[key]) result[key] = verified[key];
    if (
      account.handle &&
      verified.handle &&
      numeric(account.handle) !== numeric(verified.handle)
    ) {
      result.handle = numeric(account.handle)
        ? verified.handle
        : account.handle;
      result.alias = numeric(account.handle) ? account.handle : verified.handle;
    }
    return result;
  }
  if (!job) {
    if (loggedOut()) return { error: "LI_SIGN_IN" };
    if (blocked()) return { error: "LI_CHECKPOINT" };
    const self = nav();
    // Only the worker’s self-profile navigation may use the page's canonical identity.
    if (phase === "self" && location.pathname.startsWith("/in/")) {
      const id =
        handle(location.href) ||
        handle(document.querySelector('link[rel="canonical"]')?.href) ||
        handle(document.querySelector('meta[property="og:url"]')?.content);
      if (id && self.handle && self.handle !== id) {
        if (numeric(id) === numeric(self.handle))
          return { error: "LI_CONFLICT" };
        self.alias = numeric(id) ? id : self.handle;
        if (!numeric(id)) self.handle = id;
      } else if (id) self.handle = id;
      if (id && !self.photo)
        self.photo = photo(
          document.querySelector(
            "main img.pv-top-card-profile-picture__image--show,main .pv-top-card-profile-picture img",
          ),
        );
    }
    if (self.handle || self.member || self.photo) return self;
    const profile = document.querySelector(
      ".profile-card,.feed-identity-module,.global-nav__me,header [data-test-id='me-menu']",
    );
    const detail = profile
      ?.querySelector?.(
        "h2,h3,.profile-card-name,.profile-card-headline,.t-bold,.t-black--light,[aria-label]",
      )
      ?.textContent?.trim();
    const signedIn = document.querySelector(
      'nav a[href*="/mynetwork/"],header a[href*="/messaging/"],.global-nav__me,button[aria-label="Me"]',
    );
    return signedIn || detail ? { partial: true } : null;
  }
  const matches = (current) => compare(current) === true;
  const actor = (root) => ({
    handle: handle(root?.querySelector?.('a[href*="/in/"]')?.href),
    photo: photo(root?.querySelector?.("img")),
  });
  const find = () => {
    const posts = [
      ...document.querySelectorAll("main [data-urn],main [data-id]"),
    ].filter((el) =>
      [el.dataset.urn, el.dataset.id].includes(job.url.split("/").at(-2)),
    );
    return posts.length === 1 ? posts[0] : null;
  };
  const safe = () => {
    if (blocked() || loggedOut()) return "LinkedIn warning";
    if (location.origin + location.pathname !== job.url)
      return "Check LinkedIn";
    const current = nav();
    const same = compare(current);
    if (same === false) return mismatch(current);
    if (same && current.photo && (current.handle || current.member))
      account = { ...account, photo: current.photo };
    if (
      !same &&
      (!verified || current.handle || current.member || current.photo)
    )
      return unknown;
  };
  for (let i = 0; i < 20 && !find(); i++) {
    if (blocked()) return "LinkedIn warning";
    await wait();
  }
  const problem = safe();
  if (problem) return problem;
  const post = find();
  if (!post) return "Check LinkedIn";
  const ownComment = () =>
    [
      ...post.querySelectorAll(
        "article.comments-comment-item, article.comments-comment-entity",
      ),
    ].find(
      (el) =>
        matches(actor(el)) &&
        [
          ...el.querySelectorAll(
            ".comments-comment-item__main-content,.comments-comment-item__commentary,.comments-comment-entity__content,.update-components-text",
          ),
        ].some((t) => t.innerText.trim() === job.text),
    );
  // Read-only branch. Never open an editor or click through analytics.
  if (phase === "metrics") {
    const reply = ownComment();
    const read = (root, selector, label) => {
      const el = root?.querySelector(selector);
      if (!el || !el.getClientRects().length) return null;
      for (const text of [el.getAttribute("aria-label"), el.innerText]) {
        const match = text
          ?.trim()
          .match(/^(\d{1,3}(?:,\d{3})+|\d+)(?:\s+(.+))?$/);
        if (match && (!match[2] || label.test(match[2]))) {
          const n = Number(match[1].replaceAll(",", ""));
          if (Number.isSafeInteger(n)) return n;
        }
      }
      return null;
    };
    const counts = post.querySelector(".social-details-social-counts");
    const analytics = post.querySelector('a[href*="/analytics/post-summary/"]');
    const author = post.querySelector(
      ".update-components-actor,.feed-shared-actor",
    );
    const own = !!analytics && matches(actor(author));
    return {
      likes: read(
        counts,
        ".social-details-social-counts__reactions-count,button[aria-label$=' reactions'],button[aria-label$=' likes']",
        /^(likes?|reactions?)$/i,
      ),
      comments: read(
        counts,
        ".social-details-social-counts__comments button,button[aria-label$=' comments']",
        /^comments?$/i,
      ),
      replyLikes: read(
        reply,
        ".comments-comment-social-bar__reactions-count,.comments-comment-social-bar__reaction-count,button[aria-label$=' reactions']",
        /^(likes?|reactions?)$/i,
      ),
      replyComments: read(
        reply,
        ".comments-comment-social-bar__replies-count,.comments-comment-social-bar__reply-count,button[aria-label$=' replies']",
        /^(repl(y|ies)|comments?)$/i,
      ),
      own,
      views: own
        ? read(
            post,
            'a[href*="/analytics/post-summary/"] [data-test-id="view-count"],a[href*="/analytics/post-summary/"][aria-label$=" views"],.analytics-entry-point__views',
            /^views?$/i,
          )
        : null,
    };
  }
  if (ownComment()) return "Check LinkedIn";
  const box = () =>
    post.querySelector(".comments-comment-box, .comments-comment-box--cr");
  if (!box() && phase === "prepare") {
    const open = post.querySelector(
      "button.comment-button,button.social-actions-button[aria-label='Comment']",
    );
    if (!open) return "Editor unavailable";
    open.click();
    for (let i = 0; i < 10 && !box(); i++) {
      if (blocked()) return "LinkedIn warning";
      await wait();
    }
  }
  const form = box();
  const editor = form?.querySelector(
    '[contenteditable="true"][role="textbox"],.ql-editor[contenteditable="true"]',
  );
  if (
    !editor ||
    !editor.getClientRects().length ||
    form.closest(".comments-comment-item,.comments-comment-entity")
  )
    return "Editor unavailable";
  const editorIdentity = actor(form);
  if (form.querySelector('a[href*="/company/"]')?.href?.includes("/company/"))
    return unknown;
  const same = compare(editorIdentity);
  if (!same) return same === false ? mismatch(editorIdentity) : unknown;
  if (phase === "prepare") {
    if (editor.innerText.trim() || safe()) return "Check LinkedIn";
    editor.focus();
    if (!document.execCommand("insertText", false, job.text))
      return "Editor unavailable";
    return editor.innerText.trim() === job.text
      ? "ready"
      : "Editor unavailable";
  }
  const submit = form.querySelector(
    "button.comments-comment-box__submit-button,button.comments-comment-box__submit-button--cr",
  );
  if (
    phase !== "submit" ||
    !submit ||
    submit.disabled ||
    submit.getAttribute("aria-disabled") === "true" ||
    editor.innerText.trim() !== job.text
  )
    return "Editor unavailable";
  if (safe() || find() !== post) return "Check LinkedIn";
  submit.click();
  for (let i = 0; i < 25; i++) {
    await wait();
    const problem = safe();
    if (problem) return problem;
    const own = ownComment();
    if (
      own?.isConnected &&
      !own.querySelector('[aria-busy="true"]') &&
      !editor.innerText.trim()
    ) {
      const link = own.querySelector('a[href*="commentUrn="]')?.href;
      const urn = own.dataset.id || own.dataset.urn;
      if (
        link?.startsWith("https://www.linkedin.com/feed/update/") ||
        /^urn:li:comment:/.test(urn || "")
      )
        return {
          posted: true,
          ...(link?.startsWith("https://www.linkedin.com/feed/update/") && {
            url: link,
          }),
        };
    }
  }
  return "Delivery unconfirmed";
}
