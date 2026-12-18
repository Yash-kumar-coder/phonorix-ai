
(function(){
  "use strict";
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---- signature approval-card loop: thread -> intent highlight -> draft -> approve ---- */
  var scenarios = [
    {
      chipClass:"chip reddit", chipText:"r/",
      where:"r/freelance", who:"· u/solo_designer", when:"2h ago",
      title:"Every invoicing tool is built for agencies. What do solo people use?",
      text:"I have tried three tools this month and they all want me to invite a team I do not have. <mark class=\"intent\">I just need something simple to send an invoice and get paid</mark> — any recommendations?",
      score:92, intent:"Asking to buy", tone:"Helpful, no pitch",
      draft:"For solo work the checklist is short: invoice, payment link, automatic reminder. That narrow thing is exactly what I built after quitting the agency tools — happy to share it if useful, and either way, skip anything with seats."
    },
    {
      chipClass:"chip linkedin", chipText:"in",
      where:"LinkedIn", who:"· Operations consultant", when:"4h ago",
      title:"A client asked me a simple question today and I had no good answer.",
      text:"She runs a one-person consultancy and wants invoicing without an accounting suite, team seats, or a sales call. <mark class=\"intent\">What are people actually using for this?</mark>",
      score:87, intent:"Asking for a tool", tone:"Professional, brief",
      draft:"This gap is real — most tools are priced and built for teams. I built a deliberately small one for solo consultants: send the invoice, share a payment link, reminders handle themselves. Happy to pass it along for your client."
    }
  ];

  var card = document.getElementById("approvalCard");
  var els = {
    chip:document.getElementById("srcChip"),
    where:document.getElementById("srcWhere"),
    who:document.getElementById("srcWho"),
    when:document.getElementById("srcWhen"),
    title:document.getElementById("threadTitle"),
    text:document.getElementById("threadText"),
    scoreVal:document.getElementById("scoreVal"),
    scoreBar:document.getElementById("scoreBar"),
    intent:document.getElementById("intentVal"),
    tone:document.getElementById("toneVal"),
    draft:document.getElementById("draftText"),
    approveLabel:document.getElementById("approveLabel")
  };

  var index = 0, timers = [], paused = false, userHold = false;

  function render(s){
    els.chip.className = s.chipClass;
    els.chip.textContent = s.chipText;
    els.where.textContent = s.where;
    els.who.textContent = s.who;
    els.when.textContent = s.when;
    els.title.textContent = s.title;
    els.text.innerHTML = s.text;
    els.scoreVal.textContent = s.score + "%";
    els.scoreBar.style.setProperty("--w", s.score + "%");
    els.intent.textContent = s.intent;
    els.tone.textContent = s.tone;
    els.draft.textContent = s.draft;
    els.approveLabel.textContent = "Approve & post";
  }
  function clearTimers(){ timers.forEach(clearTimeout); timers = []; }
  function at(ms, fn){ timers.push(setTimeout(fn, ms)); }

  function play(){
    clearTimers();
    card.classList.remove("is-highlighted","has-draft","is-pressing","is-approved","swapping");
    render(scenarios[index]);
    if (reduced){
      card.classList.add("is-highlighted","has-draft","is-approved");
      els.approveLabel.textContent = "Posted";
      return;
    }
    at(600,  function(){ card.classList.add("is-highlighted"); });
    at(2000, function(){ card.classList.add("has-draft"); });
    at(4600, function(){ if(!userHold) card.classList.add("is-pressing"); });
    at(4780, function(){
      card.classList.remove("is-pressing");
      if(!userHold){ card.classList.add("is-approved"); els.approveLabel.textContent = "Posted"; }
    });
    function advance(){
      if (paused || userHold){ at(1200, advance); return; }
      card.classList.add("swapping");
      at(320, function(){ index = (index + 1) % scenarios.length; play(); });
    }
    at(7500, advance);
  }
  play();

  card.addEventListener("mouseenter", function(){ paused = true; });
  card.addEventListener("mouseleave", function(){ paused = false; });

  /* let visitors press the real controls */
  function holdThenResume(){
    userHold = true; clearTimers();
    at(3600, function(){ userHold = false; index = (index + 1) % scenarios.length; play(); });
  }
  document.getElementById("approveBtn").addEventListener("click", function(){
    card.classList.add("is-highlighted","has-draft","is-approved");
    els.approveLabel.textContent = "Posted";
    holdThenResume();
  });
  document.getElementById("rejectBtn").addEventListener("click", function(){
    userHold = true; clearTimers();
    card.classList.add("swapping");
    at(320, function(){ userHold = false; index = (index + 1) % scenarios.length; play(); });
  });
  document.getElementById("editBtn").addEventListener("click", function(){
    card.classList.add("is-highlighted","has-draft");
    card.classList.remove("is-approved");
    els.approveLabel.textContent = "Approve & post";
    els.draft.setAttribute("contenteditable","true");
    els.draft.focus();
    userHold = true; clearTimers();
  });
  els.draft.addEventListener("blur", function(){ els.draft.removeAttribute("contenteditable"); holdThenResume(); });

  /* ---- hero radar: one calm green sweep travelling left to right ----
     The edge position is measured against each pill's real geometry, so a
     pill lights green exactly while the sweep passes over it — on any
     width, however the pills wrap. Then it rests before the next pass. */
  var sources = document.querySelector(".sources");
  var radarSweep = sources ? sources.querySelector(".radar-sweep") : null;
  if (sources && radarSweep && !reduced){
    var sourcePills = Array.prototype.slice.call(sources.querySelectorAll(".source-pill:not(.soon)"));
    var radarCycle = 7600, radarTravel = 5200, radarWidth = 88;
    var radarStart = performance.now() - 1250;
    function radarFrame(now){
      var elapsed = (now - radarStart) % radarCycle;
      if (elapsed > radarTravel){
        radarSweep.style.opacity = "0";
        sourcePills.forEach(function(pill){ pill.classList.remove("is-scanned"); });
      } else {
        var p = elapsed / radarTravel;
        /* leading edge: enters from the left, exits fully past the right */
        var x = -4 + (sources.clientWidth + radarWidth + 8) * p;
        radarSweep.style.transform = "translateX(" + (x - radarWidth) + "px)";
        radarSweep.style.opacity = String(Math.max(0, Math.min(1, p / .05, (1 - p) / .07)));
        sourcePills.forEach(function(pill){
          var left = pill.offsetLeft, right = left + pill.offsetWidth;
          pill.classList.toggle("is-scanned", x >= left - 2 && x <= right + 30);
        });
      }
      requestAnimationFrame(radarFrame);
    }
    requestAnimationFrame(radarFrame);
  }

  /* ---- hero product link: honest preview, nothing is sent anywhere ---- */
  var productForm = document.getElementById("productForm");
  var productInput = document.getElementById("productInput");
  var productNote = document.getElementById("productNote");
  productForm.addEventListener("submit", function(e){
    e.preventDefault();
    var raw = productInput.value.trim();
    if (!raw){
      productNote.textContent = "Paste a link, or describe the product in a sentence — either works.";
      productInput.focus();
      return;
    }
    var label = raw.replace(/^https?:\/\//i,"").replace(/\/.*$/,"");
    if (label.length > 42) label = label.slice(0,42) + "…";
    productNote.innerHTML = "";
    var b = document.createElement("b"); b.textContent = label;
    productNote.appendChild(b);
    productNote.appendChild(document.createTextNode(" — at launch we would read this, then start scanning. Join early access below to be in the first group."));
    var demo = document.createElement("a");
    demo.href="/demo/";
    demo.textContent=" Try the demo →";
    demo.addEventListener("click", function(){ try {sessionStorage.setItem("description",raw)} catch {} });
    productNote.appendChild(demo);
    index = 0; userHold = false; play();
  });

  /* ---- early access: front-end preview only, no server storage claimed ---- */
  var emailForm = document.getElementById("emailForm");
  var emailInput = document.getElementById("emailInput");
  var emailNote = document.getElementById("emailNote");
  var emailBtn = document.getElementById("emailBtn");
  emailForm.addEventListener("submit", function(e){
    e.preventDefault();
    var v = emailInput.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)){
      emailNote.textContent = "That email does not look complete — check it and try again.";
      emailNote.classList.remove("ok");
      emailInput.focus();
      return;
    }
    emailBtn.textContent = "You're in";
    emailBtn.disabled = true;
    emailInput.disabled = true;
    emailNote.textContent = "Welcome aboard, " + v + ". This is a design preview, so your email has not been stored on a server yet — the live list opens with the product.";
    emailNote.classList.add("ok");
  });


  /* ---- existing intent highlights paint in on scroll + gentle reveal ----
     Only the buying-intent phrases already marked in the example posts
     (Problem cards, Solution queue, What-we-provide threads). The hero
     card's mark is driven by its own loop above, so it is excluded here. */
  var highlights = Array.prototype.slice.call(document.querySelectorAll("mark.intent")).filter(function(el){
    return !card.contains(el);
  });
  highlights.forEach(function(el){
    var section = el.closest("section");
    var peers = section ? Array.prototype.slice.call(section.querySelectorAll("mark.intent")) : [el];
    el.style.setProperty("--hl-delay", (200 + peers.indexOf(el) * 280) + "ms");
  });
  if (reduced || !("IntersectionObserver" in window)){
    highlights.forEach(function(el){ el.classList.add("in"); });
  } else {
    var revealEls = Array.prototype.slice.call(document.querySelectorAll(
      ".sec-head,.pain-row,.post-card,.scattered-caption,.pipe-card,.principle,.feature,.step,.faq-side,.faq-list,.cta-panel"));
    revealEls.forEach(function(el){
      el.classList.add("reveal");
      var sibs = Array.prototype.filter.call(el.parentNode.children, function(c){ return c.classList && c.classList.contains(el.classList[0]); });
      var i = sibs.indexOf(el);
      if (i > 0) el.style.transitionDelay = Math.min(i,5) * 90 + "ms";
    });
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        if (e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, {threshold:.18, rootMargin:"0px 0px -6% 0px"});
    revealEls.concat(highlights).forEach(function(el){ io.observe(el); });
    /* clear stagger delay after reveal so hover lifts stay snappy */
    revealEls.forEach(function(el){
      el.addEventListener("transitionend", function(){ el.style.transitionDelay = "0ms"; }, {once:true});
    });
  }

  /* one FAQ open at a time */
  var faqs = Array.prototype.slice.call(document.querySelectorAll(".faq-list details"));
  faqs.forEach(function(d){
    d.addEventListener("toggle", function(){
      if (d.open) faqs.forEach(function(o){ if (o !== d) o.open = false; });
    });
  });
})();
