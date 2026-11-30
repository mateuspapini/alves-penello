/* Alves Penello · calculadoras
   Tudo é calculado no navegador. Nada é enviado, a não ser que a pessoa
   toque no botão do WhatsApp do resultado. */
(function () {
  "use strict";

  /* ======================================================================
     REGRAS DE CÁLCULO
     Contratos a partir de 28/12/2018 seguem a Lei do Distrato (Lei 13.786/2018).
     Contratos anteriores: retenção de 25% sobre o valor pago, sem diferenciar
     patrimônio de afetação (parâmetro da jurisprudência, definido pelo escritório).
     ====================================================================== */
  var LEI_DISTRATO = Date.UTC(2018, 11, 28);
  var REGRAS = {
    semAfetacao: { retMin: 0.10, retMax: 0.25, prazo: "até 180 dias após o distrato" },   // art. 67-A da Lei 4.591/1964
    comAfetacao: { retMin: 0.10, retMax: 0.50, prazo: "até 30 dias após o habite-se" },
    lote: { retContratoMax: 0.10, prazo: "em até 12 parcelas mensais" },                   // art. 32-A da Lei 6.766/1979
    antes: { retencao: 0.25, prazo: "de uma só vez (Súmula 543 do STJ)" },
    multaAluguelPadrao: 3
  };
  var RESSALVA = "Este cálculo é uma estimativa, feita com base nas regras gerais da legislação e da jurisprudência. O resultado pode variar conforme as cláusulas do contrato e as particularidades de cada caso, que devem ser analisadas por um advogado.";
  var RELATORIO_FIM = "Não constitui parecer jurídico nem estabelece relação advogado-cliente.";
  var AVISO_ANTES = "Contrato anterior à Lei do Distrato: estimativa baseada nos parâmetros da jurisprudência.";
  var MSG_DISTRATO = "Olá! Fiz uma estimativa na calculadora de rescisão de compra e venda do site e gostaria de uma análise do meu contrato.";
  var CHAMADA = "Se desejar, envie a sua simulação para uma análise do contrato.";

  /* ---------- utilitários ---------- */
  var BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  var DT = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });
  var DIA = 86400000;

  function reais(v) { return BRL.format(Math.max(0, Math.round(v * 100) / 100)); }
  function lerReais(s) { var d = String(s || "").replace(/\D/g, ""); return d ? parseInt(d, 10) / 100 : 0; }
  function lerData(s) { if (!s) return null; var p = s.split("-"); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function hoje() { var n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())); }
  function dias(a, b) { return Math.round((b - a) / DIA); }
  function somaMeses(d, m) {
    var r = new Date(d.getTime()), dia = r.getUTCDate();
    r.setUTCDate(1); r.setUTCMonth(r.getUTCMonth() + m);
    var ultimo = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
    r.setUTCDate(Math.min(dia, ultimo));
    return r;
  }
  function mesesDias(m, d) {
    var t = [];
    if (m) t.push(m + (m === 1 ? " mês" : " meses"));
    if (d || !m) t.push(d + (d === 1 ? " dia" : " dias"));
    return t.join(" e ");
  }
  function entre(a, b) { var m = 0; while (somaMeses(a, m + 1) <= b) m++; return mesesDias(m, dias(somaMeses(a, m), b)); }
  function pct(x) { return (x * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%"; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function reduz() { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
  function evento(nome, dados) { if (window.apEvento) window.apEvento(nome, dados); }
  function faixa(min, max) {
    if (max == null) return "A partir de " + reais(min);
    if (Math.round(min) === Math.round(max)) return reais(min);
    return "Entre " + reais(min) + " e " + reais(max);
  }

  /* máscara de moeda: a pessoa digita só números */
  document.querySelectorAll("[data-dinheiro]").forEach(function (i) {
    i.addEventListener("input", function () { var v = lerReais(i.value); i.value = v ? BRL.format(v) : ""; });
  });

  /* ---------- erros por campo ---------- */
  function marcar(campo, texto) {
    var alvo = document.getElementById(campo.id + "-erro");
    campo.setAttribute("aria-invalid", texto ? "true" : "false");
    if (alvo) { alvo.textContent = texto || ""; alvo.hidden = !texto; }
  }
  function limpar(form) { form.querySelectorAll("[aria-invalid]").forEach(function (c) { marcar(c, ""); }); }
  function reprovar(lista) {
    lista.forEach(function (e) { marcar(e[0], e[1]); });
    if (lista.length) lista[0][0].focus();
    return lista.length > 0;
  }
  function limparAoDigitar(form) {
    form.addEventListener("input", function (e) {
      if (e.target.getAttribute && e.target.getAttribute("aria-invalid") === "true") marcar(e.target, "");
    });
  }

  /* ---------- painel de resultado ---------- */
  var ZAP = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 20.5l1.4-4.7A8.5 8.5 0 1 1 8.1 19.2z"/><path d="M9.2 8.3c-.6 1 .1 2.9 1.7 4.6s3.6 2.5 4.7 1.9l.5-1.3-2-1.1-.9.8c-.9-.4-1.7-1.2-2.1-2.1l.8-.9-1.1-2z"/></svg>';

  /* A ressalva fica logo abaixo do valor. O bloco do relatório só aparece na impressão (ou no PDF),
     com a data da simulação. */
  function mostrar(caixa, o) {
    var linhas = (o.linhas || []).map(function (l) { return "<div><dt>" + esc(l[0]) + "</dt><dd>" + esc(l[1]) + "</dd></div>"; }).join("");
    var barra = "";
    if (o.barra) {
      var p = Math.max(0, Math.min(100, o.barra.feito * 100));
      barra = '<div class="barra" role="img" aria-label="' + esc(o.barra.rotuloFeito + ": " + o.barra.feitoTxt + ". " + o.barra.rotuloResto + ": " + o.barra.restoTxt) + '">' +
        '<div class="barra__trilho"><div class="barra__feito" style="width:' + p.toFixed(1) + '%"></div></div>' +
        '<div class="barra__leg"><span>' + esc(o.barra.rotuloFeito) + " · " + esc(o.barra.feitoTxt) + "</span><span>" + esc(o.barra.rotuloResto) + " · " + esc(o.barra.restoTxt) + "</span></div></div>";
    }
    var data = DT.format(hoje());
    caixa.innerHTML =
      '<p class="res__marca">Alves Penello Advocacia e Consultoria · ' + esc(o.titulo) + "</p>" +
      '<p class="res__tag">' + esc(o.tag) + "</p>" +
      '<p class="res__rot">' + esc(o.rotulo) + "</p>" +
      '<p class="res__valor' + (o.faixa ? " res__valor--faixa" : "") + '">' + esc(o.valor) + "</p>" +
      (o.destaque ? '<p class="res__destaque">' + esc(o.destaque) + "</p>" : "") +
      '<p class="res__aviso">' + esc(RESSALVA) + "</p>" +
      (o.sub ? '<p class="res__sub">' + esc(o.sub) + "</p>" : "") + barra +
      (linhas ? '<dl class="res__linhas">' + linhas + "</dl>" : "") +
      (o.nota ? '<p class="res__nota">' + esc(o.nota) + "</p>" : "") +
      '<p class="res__relatorio">' + esc(RESSALVA) + " Simulação gerada em " + data + ". " + esc(RELATORIO_FIM) + "</p>" +
      '<div class="res__acoes">' +
        '<p class="res__chamada">' + esc(CHAMADA) + "</p>" +
        '<a class="btn" target="_blank" rel="noopener" data-wa="resultado-' + esc(o.calc) + '" href="' + esc(window.apWhatsApp(o.msg)) + '">' + ZAP + "Enviar simulação pelo WhatsApp</a>" +
        '<button class="res__refazer" type="button" data-imprimir>Imprimir ou salvar em PDF</button>' +
      "</div>";
    evento("calc_concluida", { calculadora: o.calc });
    if (window.innerWidth < 1000) caixa.scrollIntoView({ behavior: reduz() ? "auto" : "smooth", block: "start" });
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest("[data-imprimir]")) window.print();
  });

  /* ============ 1. Rescisão de aluguel ============ */
  var al = document.getElementById("calc-aluguel");
  if (al) {
    var f1 = al.querySelector("form"), r1 = al.querySelector(".res");
    var cValor = f1.querySelector("#al-valor"), cIni = f1.querySelector("#al-inicio"), cPrazo = f1.querySelector("#al-prazo"),
      cSaida = f1.querySelector("#al-saida"), cMulta = f1.querySelector("#al-multa"), cNaoSei = f1.querySelector("#al-multa-ns");
    if (!cSaida.value) cSaida.value = hoje().toISOString().slice(0, 10);
    limparAoDigitar(f1);
    cNaoSei.addEventListener("change", function () {
      cMulta.disabled = cNaoSei.checked;
      if (cNaoSei.checked) { cMulta.value = ""; marcar(cMulta, ""); }
    });

    f1.addEventListener("submit", function (e) {
      e.preventDefault();
      limpar(f1);
      var V = lerReais(cValor.value), ini = lerData(cIni.value), P = parseInt(cPrazo.value, 10), sai = lerData(cSaida.value),
        transf = f1.querySelector("[name=al-transf]:checked").value === "sim";
      var textoMulta = String(cMulta.value).trim().replace(",", ".");
      var presumida = cNaoSei.checked || textoMulta === "";
      var M = presumida ? REGRAS.multaAluguelPadrao : parseFloat(textoMulta);
      var erros = [];
      if (!V) erros.push([cValor, "Informe o valor mensal do aluguel."]);
      if (!ini) erros.push([cIni, "Informe a data de início do contrato."]);
      if (!(P > 0)) erros.push([cPrazo, "Informe o prazo em meses. Exemplo: 30."]);
      if (!sai) erros.push([cSaida, "Informe a data em que pretende sair."]);
      else if (ini && sai < ini) erros.push([cSaida, "A saída não pode ser anterior ao início do contrato."]);
      if (!presumida && (isNaN(M) || M < 0)) erros.push([cMulta, "Informe a multa em número de aluguéis, ou marque Não sei informar."]);
      if (reprovar(erros)) return;

      var fim = somaMeses(ini, P), total = dias(ini, fim), resta = dias(sai, fim);
      var mTxt = String(M).replace(".", ",") + (M === 1 ? " aluguel" : " aluguéis");
      var prazoTxt = P + (P === 1 ? " mês" : " meses");
      var destaque = presumida ? "Para esta simulação, consideramos uma multa de 3 aluguéis. O valor efetivo depende da cláusula de rescisão do seu contrato." : "";
      var base = [["Aluguel mensal", reais(V)], ["Prazo do contrato", prazoTxt], ["Fim do contrato", DT.format(fim)], ["Saída prevista", DT.format(sai)]];
      function msg(est) {
        return "Olá! Fiz uma simulação de rescisão de aluguel no site (" + est + "; contrato de " + prazoTxt + ", multa de " + mTxt +
          (presumida ? " considerada por padrão" : "") + ", saída em " + DT.format(sai) + "). Gostaria de uma análise do meu contrato.";
      }
      var comum = { calc: "rescisao-aluguel", titulo: "Rescisão de aluguel", destaque: destaque };

      if (resta <= 0) {
        return mostrar(r1, Object.assign({}, comum, {
          tag: "Contrato por prazo indeterminado", rotulo: "Multa por quebra de prazo", valor: reais(0),
          sub: "Na data de saída, o prazo do contrato já terminou.", destaque: "",
          linhas: base.concat([["Aviso prévio", "30 dias, por escrito"]]), msg: msg("estimativa sem multa, contrato já vencido"),
          nota: "Com o contrato vencido e prorrogado por prazo indeterminado, o inquilino pode sair sem multa, desde que avise o locador por escrito com 30 dias de antecedência. Sem o aviso, o locador pode cobrar o valor de um aluguel (art. 6º da Lei 8.245/1991)."
        }));
      }
      var barra = { feito: 1 - resta / total, rotuloFeito: "Cumprido", feitoTxt: entre(ini, sai), rotuloResto: "Restante", restoTxt: entre(sai, fim) };
      if (transf) {
        return mostrar(r1, Object.assign({}, comum, {
          tag: "Hipótese de dispensa", rotulo: "Multa estimada", valor: reais(0), destaque: "",
          sub: "Transferência de trabalho determinada pelo empregador.", barra: barra,
          linhas: base.concat([["Aviso prévio", "30 dias, por escrito"]]), msg: msg("estimativa sem multa, por transferência de trabalho"),
          nota: "O parágrafo único do art. 4º da Lei 8.245/1991 dispensa a multa quando o inquilino é transferido pelo empregador para trabalhar em outra localidade, desde que avise o locador por escrito com pelo menos 30 dias de antecedência."
        }));
      }
      var prop = resta / total, integral = M * V, multa = integral * prop;
      mostrar(r1, Object.assign({}, comum, {
        tag: "Art. 4º da Lei 8.245/1991", rotulo: "Multa estimada", valor: reais(multa),
        sub: "Proporcional ao tempo que falta para o fim do contrato.", barra: barra,
        linhas: base.concat([["Multa integral (" + mTxt + ")", reais(integral)], ["Proporção aplicada", pct(prop)]]),
        msg: msg("estimativa de multa de " + reais(multa)),
        nota: "O cálculo é proporcional aos dias que restam do contrato. Além da multa, podem ser devidos aluguéis e encargos até a entrega das chaves e eventuais reparos no imóvel."
      }));
    });
  }

  /* ============ 2. Distrato imobiliário (uma tela) ============ */
  var pl = document.getElementById("calc-planta");
  if (pl) {
    var f2 = pl.querySelector("form"), r2 = pl.querySelector(".res");
    var cAss = f2.querySelector("#pl-assinatura"), cPago = f2.querySelector("#pl-pago"),
      cContrato = f2.querySelector("#pl-contrato"), cCorr = f2.querySelector("#pl-corretagem");
    limparAoDigitar(f2);

    function val(n) { var el = f2.querySelector('input[name="' + n + '"]:checked'); return el ? el.value : ""; }
    function lei() { var d = lerData(cAss.value); return !d ? "" : d.getTime() < LEI_DISTRATO ? "antes" : "depois"; }
    function sincronizar() {
      var sit = val("situacao"), tipo = val("pl-tipo"), l = lei();
      f2.querySelectorAll("[data-mostra]").forEach(function (el) {
        var ok = el.getAttribute("data-mostra").split(" ").indexOf(sit) >= 0;
        if (ok && el.hasAttribute("data-tipo")) ok = el.getAttribute("data-tipo") === tipo;
        if (ok && el.hasAttribute("data-lei") && l) ok = el.getAttribute("data-lei") === l;
        el.hidden = !ok;
      });
    }
    f2.addEventListener("change", sincronizar);
    cAss.addEventListener("input", sincronizar);
    sincronizar();

    function resultado(o) {
      mostrar(r2, Object.assign({ calc: "distrato-imobiliario", titulo: "Distrato imobiliário", msg: MSG_DISTRATO, faixa: true }, o));
    }

    f2.addEventListener("submit", function (e) {
      e.preventDefault();
      limpar(f2);
      var sit = val("situacao"), tipo = val("pl-tipo"), l = lei(), ass = lerData(cAss.value);
      var pago = lerReais(cPago.value), contrato = lerReais(cContrato.value), corr = lerReais(cCorr.value);
      var erros = [];
      if (!ass) erros.push([cAss, "Informe a data de assinatura do contrato."]);
      else if (ass > hoje()) erros.push([cAss, "A data de assinatura não pode estar no futuro."]);
      if (sit === "comprador" && l === "depois" && tipo === "lote" && !contrato) erros.push([cContrato, "Informe o valor total do contrato."]);
      if (!pago) erros.push([cPago, "Informe o total já pago."]);
      else if (sit === "comprador" && l === "depois" && corr && corr >= pago) erros.push([cCorr, "A corretagem não pode ser igual ou maior que o total pago."]);
      if (reprovar(erros)) return;
      if (l === "antes") corr = 0;

      var corrTxt = corr ? "− " + reais(corr) : "não informada";
      var destaqueAntes = l === "antes" ? AVISO_ANTES : "";
      var assinatura = ["Assinatura do contrato", DT.format(ass)];

      if (sit === "vendedor") {
        return resultado({
          tag: "Rescisão por culpa do vendedor · Súmula 543 do STJ", rotulo: "Valor a restituir", valor: reais(pago), faixa: false,
          destaque: destaqueAntes,
          sub: "Devolução integral dos valores pagos, de uma só vez e com correção, mais a multa prevista no contrato.",
          linhas: [assinatura, ["Total pago", reais(pago)], ["Multa do contrato", "a apurar no contrato"], ["Prazo de devolução", "de uma só vez"]],
          nota: "Quando a construtora ou loteadora descumpre o contrato, o comprador pode desfazê-lo e receber todos os valores pagos, de uma vez e corrigidos, além da multa prevista no contrato (Súmula 543 do STJ). A corretagem também pode ser discutida."
        });
      }

      if (l === "antes") {
        var ra = REGRAS.antes;
        return resultado({
          tag: "Distrato · contrato anterior à Lei do Distrato", rotulo: "Valor a restituir", valor: reais(pago * (1 - ra.retencao)), faixa: false,
          destaque: destaqueAntes,
          linhas: [assinatura, ["Total pago", reais(pago)], ["Retenção considerada", pct(ra.retencao) + " do valor pago"], ["Restituição", pct(1 - ra.retencao) + " do valor pago"], ["Prazo de devolução", ra.prazo]],
          nota: "Contratos assinados antes de 28/12/2018 não seguem a Lei do Distrato. A estimativa usa a retenção de 25% do valor pago, com devolução de uma só vez."
        });
      }

      if (tipo === "lote") {
        var rl = REGRAS.lote, ret = rl.retContratoMax * contrato;
        return resultado({
          tag: "Distrato de lote · art. 32-A da Lei 6.766/1979", rotulo: "Valor a restituir",
          valor: faixa(Math.max(0, pago - ret - corr), Math.max(0, pago - corr)),
          sub: "Depende da multa prevista no contrato, que a lei limita a 10% do valor do contrato.",
          linhas: [assinatura, ["Total pago", reais(pago)], ["Valor total do contrato", reais(contrato)], ["Multa do contrato", "de " + reais(0) + " a " + reais(ret)], ["Corretagem", corrTxt], ["Prazo de devolução", rl.prazo]],
          nota: "Em loteamentos, a lei limita a retenção a 10% do valor atualizado do contrato, além de despesas como corretagem e encargos pelo uso do lote, quando houver."
        });
      }

      var af = val("pl-afet"), sem = REGRAS.semAfetacao, com = REGRAS.comAfetacao;
      var f = function (r) { return [Math.max(0, pago * (1 - r.retMax) - corr), Math.max(0, pago * (1 - r.retMin) - corr)]; };
      if (af === "ns") {
        var a = f(sem), b = f(com);
        return resultado({
          tag: "Distrato em incorporação", rotulo: "Valor a restituir", valor: faixa(Math.min(a[0], b[0]), Math.max(a[1], b[1])),
          sub: "O valor depende de haver ou não patrimônio de afetação.",
          linhas: [assinatura, ["Total pago", reais(pago)], ["Sem afetação (retenção de " + pct(sem.retMin) + " a " + pct(sem.retMax) + ")", faixa(a[0], a[1])],
            ["Com afetação (retenção de " + pct(com.retMin) + " a " + pct(com.retMax) + ")", faixa(b[0], b[1])], ["Corretagem", corrTxt]],
          nota: "A lei permite multa de até 25% dos valores pagos, ou até 50% quando há patrimônio de afetação. Os percentuais podem ser revistos pela Justiça."
        });
      }
      var r = af === "sim" ? com : sem, x = f(r);
      resultado({
        tag: af === "sim" ? "Distrato com patrimônio de afetação · art. 67-A da Lei 4.591/1964" : "Distrato · art. 67-A da Lei 4.591/1964",
        rotulo: "Valor a restituir", valor: faixa(x[0], x[1]),
        linhas: [assinatura, ["Total pago", reais(pago)], ["Retenção considerada", pct(r.retMin) + " a " + pct(r.retMax) + " do valor pago"], ["Corretagem", corrTxt], ["Prazo de devolução", r.prazo]],
        nota: af === "sim"
          ? "Com patrimônio de afetação, a lei admite multa de até 50% dos valores pagos (art. 67-A, § 5º, da Lei 4.591/1964). Percentuais abusivos podem ser revistos pela Justiça."
          : "A lei admite multa de até 25% dos valores pagos, além da corretagem e de eventuais encargos pelo uso do imóvel. Os percentuais podem ser revistos pela Justiça."
      });
    });
  }
})();
