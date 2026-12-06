/* Alves Penello · comportamento comum a todas as páginas */
(function () {
  "use strict";
  var C = window.AP || {};
  var doc = document;
  var body = doc.body;

  /* ---------- medição (só depois do consentimento) ---------- */
  var CHAVE = "ap_consent";
  function ler() { try { return localStorage.getItem(CHAVE); } catch (e) { return null; } }
  function gravar(v) { try { localStorage.setItem(CHAVE, v); } catch (e) {} }
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }

  function carregarMedicao() {
    if (C.ga4) {
      var s = doc.createElement("script");
      s.async = true;
      s.src = "https://www.googletagmanager.com/gtag/js?id=" + C.ga4;
      doc.head.appendChild(s);
      gtag("js", new Date());
      gtag("config", C.ga4);
    }
    if (C.clarity) {
      window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
      var c = doc.createElement("script");
      c.async = true;
      c.src = "https://www.clarity.ms/tag/" + C.clarity;
      doc.head.appendChild(c);
    }
  }
  window.apEvento = function (nome, dados) {
    try {
      if (C.ga4 && ler() === "sim") gtag("event", nome, dados || {});
    } catch (e) {}
  };

  var aviso = doc.querySelector(".consent");
  var temMedicao = !!(C.ga4 || C.clarity);
  if (temMedicao && ler() === "sim") carregarMedicao();
  if (aviso && temMedicao && !ler()) aviso.hidden = false;
  if (aviso) {
    aviso.querySelector("[data-aceitar]").addEventListener("click", function () { gravar("sim"); aviso.hidden = true; carregarMedicao(); });
    aviso.querySelector("[data-recusar]").addEventListener("click", function () { gravar("nao"); aviso.hidden = true; });
  }
  doc.querySelectorAll("[data-cookies]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      if (!temMedicao || !aviso) return; // sem medição configurada, o link só leva à política
      e.preventDefault();
      aviso.hidden = false;
      aviso.querySelector("button").focus();
    });
  });

  /* ---------- WhatsApp ---------- */
  window.apWhatsApp = function (msg) {
    return "https://wa.me/" + C.whatsapp + "?text=" + encodeURIComponent(msg);
  };
  /* eventos de contato: cada botão de WhatsApp informa de onde veio (topo, hero, seção, serviço,
     calculadora, rodapé, flutuante); e-mail e telefone também contam */
  doc.addEventListener("click", function (e) {
    if (!e.target.closest) return;
    var a = e.target.closest("[data-wa]");
    if (a) {
      var dados = { local: a.getAttribute("data-wa") };
      if (a.hasAttribute("data-servico")) dados.servico = a.getAttribute("data-servico");
      return window.apEvento("whatsapp_click", dados);
    }
    var link = e.target.closest('a[href^="mailto:"], a[href^="tel:"]');
    if (link) {
      var onde = link.closest(".rodape") ? "rodape" : link.closest(".canais") ? "contato" : "pagina";
      window.apEvento(link.getAttribute("href").indexOf("tel:") === 0 ? "telefone_click" : "email_click", { local: onde });
    }
  });

  /* no celular, o botão flutuante sai da frente enquanto a pessoa digita num campo */
  var digitando = /^(text|number|date|email|tel|search|url)$/;
  doc.addEventListener("focusin", function (e) {
    var el = e.target;
    if (el.tagName === "TEXTAREA" || el.tagName === "SELECT" || (el.tagName === "INPUT" && digitando.test(el.type))) body.classList.add("digitando");
  });
  doc.addEventListener("focusout", function () {
    setTimeout(function () {
      var el = doc.activeElement;
      var ainda = el && (el.tagName === "TEXTAREA" || el.tagName === "SELECT" || (el.tagName === "INPUT" && digitando.test(el.type)));
      if (!ainda) body.classList.remove("digitando");
    }, 120);
  });

  /* ---------- menu no celular ---------- */
  var burger = doc.querySelector(".burger");
  var menu = doc.getElementById("menu");
  function fechar(devolverFoco) {
    body.classList.remove("menu-aberto");
    burger.setAttribute("aria-expanded", "false");
    burger.setAttribute("aria-label", "Abrir menu");
    if (devolverFoco) burger.focus();
  }
  if (burger && menu) {
    burger.addEventListener("click", function () {
      var abrir = !body.classList.contains("menu-aberto");
      if (!abrir) return fechar(false);
      body.classList.add("menu-aberto");
      burger.setAttribute("aria-expanded", "true");
      burger.setAttribute("aria-label", "Fechar menu");
    });
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) fechar(false); });
    doc.addEventListener("keydown", function (e) {
      if (!body.classList.contains("menu-aberto")) return;
      if (e.key === "Escape") return fechar(true);
      if (e.key !== "Tab") return;
      // mantém o foco entre o botão e os itens visíveis do menu enquanto ele está aberto
      var itens = [burger].concat([].slice.call(menu.querySelectorAll("a, button")).filter(function (el) { return el.offsetParent !== null; }));
      var i = itens.indexOf(doc.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); itens[itens.length - 1].focus(); }
      else if (!e.shiftKey && i === itens.length - 1) { e.preventDefault(); itens[0].focus(); }
    });
    window.matchMedia("(min-width: 1200px)").addEventListener("change", function (m) { if (m.matches) fechar(false); });
  }

  /* submenus (O escritório, Áreas de atuação, Calculadoras): abrem por clique, toque ou teclado,
     sem depender de passar o mouse */
  doc.querySelectorAll(".grupo").forEach(function (grupo) {
    var btn = grupo.querySelector(".grupo__btn");
    function abrir(sim) {
      grupo.classList.toggle("aberto", sim);
      btn.setAttribute("aria-expanded", sim ? "true" : "false");
    }
    btn.addEventListener("click", function () { abrir(!grupo.classList.contains("aberto")); });
    grupo.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && grupo.classList.contains("aberto")) { e.stopPropagation(); abrir(false); btn.focus(); }
    });
    // no desktop, fecha ao clicar fora ou ao levar o foco para fora do painel
    doc.addEventListener("click", function (e) { if (!grupo.contains(e.target) && window.innerWidth >= 1200) abrir(false); });
    grupo.addEventListener("focusout", function (e) { if (window.innerWidth >= 1200 && !grupo.contains(e.relatedTarget)) abrir(false); });
    grupo.querySelectorAll(".submenu a").forEach(function (a) { a.addEventListener("click", function () { abrir(false); }); });
  });

  /* ---------- filete do cabeçalho ao rolar ---------- */
  var topo = doc.getElementById("topo");
  var marcado = false;
  function aoRolar() {
    var r = window.scrollY > 8;
    if (r !== marcado) { marcado = r; topo.classList.toggle("rolou", r); }
  }
  if (topo) { window.addEventListener("scroll", aoRolar, { passive: true }); aoRolar(); }

  /* ---------- entrada suave dos blocos ---------- */
  var alvos = doc.querySelectorAll(".rv");
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("visto"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -6% 0px" });
    alvos.forEach(function (el) { io.observe(el); });
    window.apObservar = function (el) { io.observe(el); };
  } else {
    alvos.forEach(function (el) { el.classList.add("visto"); });
    window.apObservar = function (el) { el.classList.add("visto"); };
  }

  /* ---------- formulário de contato: dois botões de envio ----------
     "Enviar por e-mail" manda os dados ao e-mail do escritório pelo FormSubmit (AP.form_email);
     "Enviar pelo WhatsApp" monta a mensagem e abre a conversa. O aceite da política e o
     campo-isca contra robôs valem para os dois. O e-mail só é obrigatório no envio por e-mail. */
  var form = doc.getElementById("form-contato");
  if (form) {
    var EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    var campos = {
      nome: { el: form.querySelector("#f-nome"), msg: "Informe o seu nome." },
      email: { el: form.querySelector("#f-email"), msg: "Para enviar por e-mail, informe o seu e-mail." },
      assunto: { el: form.querySelector("#f-assunto"), msg: "Escolha o assunto." },
      mensagem: { el: form.querySelector("#f-msg"), msg: "Descreva brevemente a sua demanda." },
      aceite: { el: form.querySelector("#f-aceite"), msg: "Marque a caixa para concordar com a política de privacidade." }
    };
    var aviso = form.querySelector("#form-aviso");
    var botoes = [].slice.call(form.querySelectorAll("[data-canal]"));
    var canal = "email"; // botão usado; Enter num campo equivale ao primeiro botão (e-mail)
    var enviando = false;

    function erro(c, texto) {
      var alvo = doc.getElementById(c.el.id + "-erro");
      c.el.setAttribute("aria-invalid", texto ? "true" : "false");
      alvo.textContent = texto || "";
      alvo.hidden = !texto;
    }
    // devolve a mensagem de erro do campo, ou "" se estiver certo
    function conferir(c, porEmail) {
      if (c.el.type === "checkbox") return c.el.checked ? "" : c.msg;
      var v = c.el.value.trim();
      if (c === campos.email) {
        if (!v) return porEmail ? c.msg : "";
        return EMAIL_VALIDO.test(v) ? "" : "Confira o e-mail digitado.";
      }
      return v.length > 1 ? "" : c.msg;
    }
    function avisar(texto, tipo) {
      aviso.textContent = texto || "";
      aviso.className = "form__aviso" + (tipo ? " form__aviso--" + tipo : "");
    }
    function valor(c) { return c.el.value.trim(); }

    Object.keys(campos).forEach(function (k) {
      var c = campos[k];
      c.el.addEventListener("blur", function () { erro(c, conferir(c, false)); });
      c.el.addEventListener("change", function () { if (!conferir(c, false)) erro(c, ""); });
    });
    botoes.forEach(function (b) {
      b.addEventListener("click", function () { canal = b.getAttribute("data-canal"); });
    });

    function aguardar(sim) {
      enviando = sim;
      form.setAttribute("aria-busy", sim ? "true" : "false");
      botoes.forEach(function (b) { b.disabled = sim; });
      var btn = form.querySelector('[data-canal="email"]');
      var rotulo = btn.querySelector("span");
      if (sim) { btn.setAttribute("aria-busy", "true"); rotulo.setAttribute("data-rotulo", rotulo.textContent); rotulo.textContent = "Enviando…"; }
      else { btn.removeAttribute("aria-busy"); rotulo.textContent = rotulo.getAttribute("data-rotulo") || rotulo.textContent; }
    }

    function enviarPorEmail(d) {
      aguardar(true);
      var ctrl = window.AbortController ? new AbortController() : null;
      var limite = setTimeout(function () { if (ctrl) ctrl.abort(); }, 20000);
      fetch(C.form_email, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({
          "Nome": d.nome,
          "E-mail": d.email,
          "Telefone": d.tel || "Não informado",
          "Assunto": d.assunto,
          "Mensagem": d.mensagem,
          "_replyto": d.email,
          "_subject": "Contato pelo site: " + d.assunto,
          "_template": "table",
          "_captcha": "false"
        }),
        signal: ctrl ? ctrl.signal : undefined
      })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          clearTimeout(limite);
          aguardar(false);
          if (!res.ok || String(res.j.success) !== "true") throw new Error(res.j.message || "falha no envio");
          form.reset();
          Object.keys(campos).forEach(function (k) { erro(campos[k], ""); });
          avisar(form.getAttribute("data-ok-email"), "ok");
          window.apEvento("contato_enviado", { canal: "email" });
        })
        .catch(function () {
          clearTimeout(limite);
          if (enviando) aguardar(false);
          avisar(form.getAttribute("data-erro-email"), "erro");
          window.apEvento("contato_erro", { canal: "email" });
        });
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (enviando) return;
      if (e.submitter && e.submitter.hasAttribute("data-canal")) canal = e.submitter.getAttribute("data-canal");
      if (form.querySelector("[name=site]").value) return; // campo-isca: só robôs preenchem
      var porEmail = canal === "email";
      avisar("");
      var primeiro = null;
      Object.keys(campos).forEach(function (k) {
        var c = campos[k], msg = conferir(c, porEmail);
        erro(c, msg);
        if (msg && !primeiro) primeiro = c.el;
      });
      if (primeiro) return primeiro.focus();

      var d = {
        nome: valor(campos.nome),
        email: valor(campos.email),
        tel: form.querySelector("#f-tel").value.trim(),
        assunto: campos.assunto.el.value,
        mensagem: valor(campos.mensagem)
      };
      if (porEmail) return enviarPorEmail(d);

      var texto = "Olá! Meu nome é " + d.nome + "." +
        "\nAssunto: " + d.assunto +
        (d.email ? "\nE-mail: " + d.email : "") +
        (d.tel ? "\nTelefone: " + d.tel : "") +
        "\n\n" + d.mensagem;
      window.apEvento("contato_enviado", { canal: "whatsapp" });
      window.open(window.apWhatsApp(texto), "_blank", "noopener");
      avisar(form.getAttribute("data-ok-wa"), "ok");
    });
  }
})();
