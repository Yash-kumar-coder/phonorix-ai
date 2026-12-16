
(function(){
  "use strict";

  /* ---------- platform badges ---------- */
  var BADGES = {
    reddit:
      '<span class="badge reddit" aria-hidden="true">' +
      '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
      '<circle cx="18.6" cy="4.4" r="2.1" fill="#fff"/>' +
      '<path d="M12.4 8.2c.4-2.3 2-3.6 4.4-3.9" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>' +
      '<circle cx="3.4" cy="13.4" r="2.2" fill="#fff"/><circle cx="20.6" cy="13.4" r="2.2" fill="#fff"/>' +
      '<ellipse cx="12" cy="14.6" rx="7.6" ry="5.9" fill="#fff"/>' +
      '<circle cx="8.9" cy="13.9" r="1.35" fill="#FF4500"/><circle cx="15.1" cy="13.9" r="1.35" fill="#FF4500"/>' +
      '<path d="M8.6 17.3c1 .9 2.2 1.3 3.4 1.3s2.4-.4 3.4-1.3" stroke="#FF4500" stroke-width="1.4" stroke-linecap="round"/>' +
      '</svg></span>',
    x:
      '<span class="badge x" aria-hidden="true">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="#fff" aria-hidden="true">' +
      '<path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>' +
      '</svg></span>',
    linkedin: '<span class="badge linkedin" aria-hidden="true">in</span>'
  };
  var PLATFORMS = [
    { id:"reddit",   name:"Reddit",   reading:"Reading Reddit — looking for people asking for help…" },
    { id:"x",        name:"X",        reading:"Reading X — catching the frustrated, ready-to-switch posts…" },
    { id:"linkedin", name:"LinkedIn", reading:"Reading LinkedIn — where buyers ask their network…" }
  ];

  /* ---------- example conversations (labelled demo, no metrics) ---------- */
  var EXAMPLES = {
    invoice: {
      desc: "A simple invoicing tool for solo freelancers — send an invoice, share a payment link, and reminders go out on their own.",
      posts: [
        { platform:"reddit", where:"r/freelance · solo designer",
          before:"Every invoicing tool I try is built for agencies, with team seats and timesheets I will never use. ",
          intent:"I just need to send an invoice and get paid",
          after:" — what are solo freelancers actually using?",
          draft:"I had the same frustration, so full disclosure: I built a small invoicing tool just for solo freelancers. You send the invoice, the client gets a payment link, and reminders go out on their own, so you never have to chase anyone awkwardly. Happy to share it if it helps — and genuinely curious what you tried already." },
        { platform:"x", where:"indie founder",
          before:"Spent my Friday evening chasing two unpaid invoices instead of building. ",
          intent:"There has to be a simpler way to get paid on time.",
          after:"",
          draft:"That Friday-evening chase is exactly why I built my tool — invoice, payment link, automatic reminders, nothing else. The reminder coming from the system instead of from you keeps the client relationship friendly. Happy to show you how it works." },
        { platform:"linkedin", where:"operations consultant",
          before:"A client asked me today for a dead-simple invoicing tool. No accounting suite, no team seats. ",
          intent:"What are people actually using and liking?",
          after:"",
          draft:"For solo freelancers I would keep it to three things: sending the invoice, a payment link, and automatic reminders. Full disclosure, that is what I built after watching people drown in accounting suites. Happy to share the details if it helps your client." }
      ]
    },
    habit: {
      desc: "A habit tracker that takes ten seconds a day — one tap per habit, and no streaks shaming you when life happens.",
      posts: [
        { platform:"reddit", where:"r/productivity · trying again",
          before:"I have downloaded five habit apps this year and quit all of them. The streak guilt kills me every time. ",
          intent:"Is there a tracker that just lets me tick the day and move on?",
          after:"",
          draft:"The guilt loop is why most people quit, so full disclosure: I built a tracker with no streaks at all. One tap per habit, ten seconds a day, and a missed day is just a missed day. Happy to share it — and curious which app came closest for you." },
        { platform:"x", where:"building in public",
          before:"Long streak broken because I was sick. The app made me feel worse than the flu did. ",
          intent:"Someone please make a habit tracker without the guilt.",
          after:"",
          draft:"That exact moment is why mine has no streaks to break. You tick the day in one tap and move on, sick days included. Consistency should feel calm, not like a scoreboard. Happy to send it over." },
        { platform:"linkedin", where:"solo founder",
          before:"Consistency beats intensity — but most habit apps punish one missed day and people quit. ",
          intent:"What do you use to stay consistent without burning out?",
          after:"",
          draft:"I switched to thinking in weeks, not streaks: most days ticked is a good week. Full disclosure, I built a small tracker around that idea — one tap a day, no shame mechanics. Happy to share if that framing helps." }
      ]
    },
    video: {
      desc: "An AI tool that turns a product link into a short launch video — scenes, voiceover and captions done for you.",
      posts: [
        { platform:"reddit", where:"r/SaaS · launching soon",
          before:"Launching next week and I still have no demo video. I cannot edit, and agencies are way out of budget. ",
          intent:"Any tool that can make a decent launch video from my product page?",
          after:"",
          draft:"This is the exact gap I built for, so full disclosure: my tool takes your product link and produces a short launch video — scenes, voiceover and captions included. You review it before anything goes out. Happy to run your page through it if you want to see." },
        { platform:"x", where:"indie hacker",
          before:"Built the product in a weekend. The launch video has taken me three weeks and counting. ",
          intent:"There has to be a faster way.",
          after:"",
          draft:"The weekend-build, month-long-video problem is real. I made a tool that turns a product link into a short launch video, voiceover and captions done. You still approve every scene. Want me to try it on your page?" },
        { platform:"linkedin", where:"small team, big launch",
          before:"We are launching soon and video is the one thing our small team cannot produce. ",
          intent:"How are other solo founders making launch videos?",
          after:"",
          draft:"Most solo founders I talk to either skip video or lose weeks to it. Full disclosure, I built a tool that makes a short launch video straight from a product link, with voiceover and captions. Happy to share an example if it helps your launch." }
      ]
    }
  };

  function customPosts(desc){
    var clean = desc.replace(/\s+/g, " ").trim().replace(/\.+$/, "");
    if (clean.length > 160) clean = clean.slice(0, 157).trim() + "…";
    return [
      { platform:"reddit", where:"r/SaaS · small team",
        before:"Our current tool keeps getting more expensive and more complicated, and we use maybe a tenth of it. ",
        intent:"Is there a simpler alternative",
        after:" for a small team? We need to switch soon.",
        draft:"I felt the same bloat, so full disclosure: I am building in this space — " + clean + ". It is deliberately small, made for people who want the job done without the suite around it. Happy to share it, and curious what pushed you to switch." },
      { platform:"x", where:"indie founder",
        before:"Tired of doing this by hand every single week. It eats the hours I should spend building. ",
        intent:"Someone must have built a simpler way by now.",
        after:"",
        draft:"That weekly manual grind is exactly what I built against: " + clean + ". Small, focused, and you stay in control of everything it does. Happy to show you." },
      { platform:"linkedin", where:"operations consultant",
        before:"A client asked me what people are using for this today — the big suites are overkill for their size. ",
        intent:"What are people actually using and liking?",
        after:"",
        draft:"For small teams I would keep it focused rather than buying a suite. Full disclosure, I am building exactly that: " + clean + ". Happy to share the details if it helps your client." }
    ];
  }

  function pickPosts(desc){
    var d = desc.toLowerCase();
    if (/\b(invoice|invoicing|billing|freelanc)/.test(d)) return EXAMPLES.invoice.posts;
    if (/\b(habit|streak|routine|productivity)/.test(d)) return EXAMPLES.habit.posts;
    if (/\b(video|reel|shorts|voiceover|launch film)/.test(d)) return EXAMPLES.video.posts;
    return customPosts(desc);
  }

  /* ---------- helpers ---------- */
  function $(id){ return document.getElementById(id); }
  function esc(s){
    return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
                    .replace(/"/g,"&quot;").replace(/'/g,"&#39;");
  }
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var timers = [];
  function later(fn, ms){ timers.push(setTimeout(fn, reduced ? Math.min(ms, 60) : ms)); }
  function clearTimers(){ timers.forEach(clearTimeout); timers = []; }
  function platformName(id){
    for (var i = 0; i < PLATFORMS.length; i++) if (PLATFORMS[i].id === id) return PLATFORMS[i].name;
    return id;
  }
  function scrollToEl(el){
    var y = el.getBoundingClientRect().top + window.pageYOffset - 84;
    window.scrollTo({ top: Math.max(0, y), behavior: reduced ? "auto" : "smooth" });
  }

  /* ---------- scanning pills ---------- */
  var scanPills = $("scanPills");
  PLATFORMS.forEach(function(p){
    var pill = document.createElement("span");
    pill.className = "scan-pill";
    pill.id = "pill-" + p.id;
    pill.innerHTML = BADGES[p.id] + "<span>" + p.name + '</span><span class="state">Waiting</span>';
    scanPills.appendChild(pill);
  });

  /* ---------- approval queue ---------- */
  function buildCard(post){
    var card = document.createElement("article");
    card.className = "post-card";
    card.innerHTML =
      '<span class="stamp" aria-hidden="true">Approved</span>' +
      '<div class="card-main">' +
        '<div class="post-head">' + BADGES[post.platform] +
          '<span class="platform">' + platformName(post.platform) + '</span>' +
          '<span class="where">' + esc(post.where) + '</span>' +
          '<span class="intent-tag">High intent</span>' +
        '</div>' +
        '<div class="post-body">' +
          '<p class="post-text">' + esc(post.before) +
            '<mark class="intent">' + esc(post.intent) + '</mark>' + esc(post.after) + '</p>' +
          '<div class="draft">' +
            '<span class="micro">' +
              '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>' +
              'Drafted reply · in your voice</span>' +
            '<p class="draft-text"></p>' +
          '</div>' +
          '<div class="approved-note" hidden>' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#15803D" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6l7-3z"/><path d="M9 12l2 2 4-4.5"/></svg>' +
            '<span>Approved — nothing posts without your approval.</span>' +
          '</div>' +
          '<div class="card-actions">' +
            '<button class="btn btn-quiet" type="button" data-act="reject">Reject</button>' +
            '<button class="btn btn-ghost" type="button" data-act="edit">Edit</button>' +
            '<span class="spacer"></span>' +
            '<button class="btn btn-dark" type="button" data-act="approve">' +
              '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12.5l5 5L19.5 7"/></svg>' +
              '<span class="approve-label">Approve</span></button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="rejected-bar" hidden>' + BADGES[post.platform] +
        '<span>' + platformName(post.platform) + ' conversation rejected — it will never be posted.</span>' +
        '<button class="btn btn-ghost" type="button" data-act="undo">Undo</button>' +
      '</div>';

    var draftBox  = card.querySelector(".draft");
    var draftText = card.querySelector(".draft-text");
    var editBtn   = card.querySelector('[data-act="edit"]');
    var approveBtn= card.querySelector('[data-act="approve"]');
    var editor = null;
    draftText.textContent = post.draft;

    function saveDraft(){
      if (!editor) return;
      var value = editor.value.trim();
      if (value) draftText.textContent = value;
      editor.remove(); editor = null;
      draftText.hidden = false;
      editBtn.textContent = "Edit";
    }

    card.addEventListener("click", function(e){
      var btn = e.target.closest("[data-act]");
      if (!btn || btn.disabled) return;
      var act = btn.getAttribute("data-act");

      if (act === "edit"){
        if (editor){ saveDraft(); return; }
        editor = document.createElement("textarea");
        editor.maxLength = 1500; editor.value = draftText.textContent;
        editor.setAttribute("aria-label", "Edit the drafted reply");
        draftText.hidden = true;
        draftBox.appendChild(editor);
        editBtn.textContent = "Save draft";
        editor.focus();
        editor.setSelectionRange(editor.value.length, editor.value.length);
      }
      else if (act === "approve"){
        saveDraft();
        card.classList.add("is-approved");
        card.querySelector(".approved-note").hidden = false;
        approveBtn.disabled = true;
        approveBtn.querySelector(".approve-label").textContent = "Approved";
        editBtn.disabled = true;
        card.querySelector('[data-act="reject"]').disabled = true;
      }
      else if (act === "reject"){
        saveDraft();
        card.classList.add("is-rejected");
        card.querySelector(".card-main").hidden = true;
        card.querySelector(".rejected-bar").hidden = false;
      }
      else if (act === "undo"){
        card.classList.remove("is-rejected");
        card.querySelector(".card-main").hidden = false;
        card.querySelector(".rejected-bar").hidden = true;
      }
    });

    return card;
  }

  /* ---------- the run: scan, then queue ---------- */
  var running = false;
  function runDemo(desc){
    if (running) return;
    running = true;
    clearTimers();

    var findBtn = $("findBtn");
    findBtn.disabled = true;

    var scanZone = $("scanZone"), queueZone = $("queueZone");
    var scanPanel = $("scanPanel"), queuePanel = $("queuePanel");
    var stage = $("scanStage"), status = $("scanStatus"), statusText = $("scanStatusText");

    queueZone.hidden = true;
    queuePanel.classList.remove("in");
    $("queue").innerHTML = "";
    PLATFORMS.forEach(function(p){
      var pill = $("pill-" + p.id);
      pill.classList.remove("lit");
      pill.querySelector(".state").textContent = "Waiting";
    });
    status.classList.remove("done");
    statusText.textContent = "Starting the scan…";

    scanZone.hidden = false;
    requestAnimationFrame(function(){
      scanPanel.classList.add("in");
      stage.classList.add("scanning");
      scrollToEl(scanZone);
    });

    PLATFORMS.forEach(function(p, i){
      later(function(){
        statusText.textContent = p.reading;
        var pill = $("pill-" + p.id);
        pill.classList.add("lit");
        pill.querySelector(".state").textContent = "Reading";
      }, 350 + i * 750);
      later(function(){
        $("pill-" + p.id).querySelector(".state").textContent = "✓ Found";
      }, 350 + i * 750 + 620);
    });

    later(function(){
      stage.classList.remove("scanning");
      status.classList.add("done");
      statusText.textContent = "Three conversations found — example posts for this demo, one from each platform.";

      var posts = pickPosts(desc);
      var queue = $("queue");
      var cards = posts.map(function(post){
        var card = buildCard(post);
        queue.appendChild(card);
        return card;
      });
      queueZone.hidden = false;
      requestAnimationFrame(function(){
        queuePanel.classList.add("in");
        scrollToEl(queueZone);
        cards.forEach(function(card, i){
          later(function(){ card.classList.add("in"); }, 200 + i * 380);
        });
      });

      running = false;
      findBtn.disabled = false;
    }, 350 + PLATFORMS.length * 750 + 250);
  }

  /* ---------- launch video: poster first, file loads on tap ---------- */
  var launchVideo = $("launchVideo"), videoPlay = $("videoPlay");
  var videoStarted = false;
  videoPlay.addEventListener("click", function(){
    videoStarted = true;
    /* take the poster overlay out of the page entirely, so nothing can
       stay covering the native player once playback begins */
    videoPlay.hidden = true;
    if (videoPlay.parentNode) videoPlay.parentNode.removeChild(videoPlay);
    /* nothing was preloaded, so start the load explicitly, then play in
       the same tap so phone browsers allow it with sound */
    if (launchVideo.readyState === 0) launchVideo.load();
    var attempt = launchVideo.play();
    if (attempt && attempt.catch) attempt.catch(function(){
      /* leave the native controls showing so a second tap can play it */
    });
  });
  launchVideo.addEventListener("error", function(){
    if (!videoStarted) return; /* only after a real load attempt */
    $("videoNote").hidden = false;
  }, true);

  /* ---------- step 1 wiring ---------- */
  var input = $("productInput"), note = $("describeNote");

  $("describeForm").addEventListener("submit", function(e){
    e.preventDefault();
    var desc = input.value.trim();
    if (!desc){
      note.textContent = "Describe your product in a line — or tap one of the ready examples.";
      input.focus();
      return;
    }
    note.textContent = "";
    runDemo(desc);
  });

  document.querySelectorAll("[data-example]").forEach(function(btn){
    btn.addEventListener("click", function(){
      var ex = EXAMPLES[btn.getAttribute("data-example")];
      input.value = ex.desc;
      note.textContent = "";
      runDemo(ex.desc);
    });
  });

  try {
    var prior = sessionStorage.getItem("description");
    sessionStorage.removeItem("description");
    if (prior) input.value = prior.slice(0,200);
  } catch {}
  input.addEventListener("input", function(){ note.textContent = ""; });

  /* ---------- early access (demo only — nothing is saved or sent) ---------- */
  $("emailForm").addEventListener("submit", function(e){
    e.preventDefault();
    var email = $("emailInput").value.trim();
    var emailNote = $("emailNote");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
      emailNote.textContent = "That email looks incomplete — check it and try again.";
      $("emailInput").focus();
      return;
    }
    emailNote.textContent = "";
    $("emailForm").hidden = true;
    $("ctaNote").hidden = true;
    $("ctaSuccess").hidden = false;
  });
})();
