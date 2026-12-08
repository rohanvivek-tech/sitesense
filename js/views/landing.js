// Landing page. The product preview is computed from the labelled demonstration dataset, not real projects.

function renderLanding() {
  const demo = buildDemoWorkspace();
  const byName = n => demo.find(p => p.meta.name.includes(n));
  const hist = ['Tech Park A', 'Office Block B', 'IT Campus C'].map(byName);
  const proposed = byName('Proposed');
  const sup = hist.map(h => { const r = analyseProject(h).rows.find(x => x.line.category === 'superstructure'); return { name: h.meta.name.replace('Demo · ', '').split(',')[0], est: r.line.estimate * 1e7 / h.meta.areaSqft, out: r.outturn * 1e7 / h.meta.areaSqft, pct: r.pct, year: h.meta.priceBasisYear }; });
  const a = analyseProject(hist[0]);
  const bars = a.rows.filter(r => ['superstructure', 'mep', 'prelims', 'facade', 'finishes'].includes(r.line.category));
  const maxB = Math.max(...bars.map(r => Math.max(r.line.estimate, r.outturn)));
  const base = baseline(proposed.assumptions);
  const scen = [{ n: 'Base estimate', r: base }, { n: 'Construction +10%', r: runModel(proposed.assumptions, { cons: 10, commit: 'pre' }) }, { n: 'Six-month delay', r: runModel(proposed.assumptions, { delay: 6, commit: 'pre' }) }];

  $('#landing').innerHTML = `
  <section class="l-hero">
    <div class="l-wrap l-hero-grid">
      <div class="l-hero-copy">
        <p class="l-eyebrow">SiteSense · Build with clarity. Invest with confidence.</p>
        <h1>Stop repeating last project’s cost overruns.</h1>
        <p class="l-lead">Put in your old budgets and final costs. SiteSense shows where you went over, checks your next budget against similar finished projects, and shows the profit before you commit.</p>
        <div class="l-cta"><a class="btn btn-primary btn-lg" href="#/demo">Try it with sample projects</a><a class="btn btn-secondary btn-lg" href="#/signin">Create a free account</a></div>
        <p class="l-try tiny subtle">No sign-up needed to try it. Free during the pilot.</p>
        <ul class="l-points"><li>Estimates compared with actual outcomes, category by category</li><li>Recorded reasons for every overrun, marked confirmed or unverified</li><li>New budgets checked against comparable completed projects</li></ul>
      </div>

      <figure class="l-preview" aria-label="Illustrative product preview using demonstration data">
        <div class="lp-bar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="lp-title">Budget check · Proposed Whitefield office</span><span class="badge badge-accent">Demonstration data</span></div>
        <div class="lp-body">
          <div class="lp-block">
            <p class="meta-label">Building frame (RCC and steel), similar finished projects</p>
            <table class="table compact lp-table"><thead><tr><th>Project</th><th class="num">Budget</th><th class="num">Final</th><th class="num">Difference</th></tr></thead>
              <tbody>${sup.map(s => `<tr><td>${esc(s.name)} <span class="tiny subtle">${s.year}</span></td><td class="num">₹${Math.round(s.est).toLocaleString('en-IN')}</td><td class="num">₹${Math.round(s.out).toLocaleString('en-IN')}</td><td class="num neg">${pctSigned(s.pct)}</td></tr>`).join('')}</tbody></table>
            <p class="tiny subtle">₹ per sq ft of built-up area, at each project’s own prices</p>
          </div>
          <div class="lp-block">
            <p class="meta-label">Budget versus final cost, Tech Park A</p>
            <div class="lp-bars">${bars.map(r => `<div class="lp-bar-row"><span>${esc(catLabel(r.line.category).split(' (')[0].split(' and ')[0])}</span><div class="lp-bar-pair"><i class="lg-est" style="width:${r.line.estimate / maxB * 100}%"></i><i class="lg-out" style="width:${r.outturn / maxB * 100}%"></i></div><b class="${r.status === 'over' ? 'neg' : 'pos'}">${pctSigned(r.pct)}</b></div>`).join('')}</div>
            <div class="legend-inline"><span><i class="lg lg-est"></i>Budget</span><span><i class="lg lg-out"></i>Final cost</span></div>
          </div>
          <div class="lp-block lp-profit">
            <div><span class="meta-label">Projected profit</span><b>${cr(base.profit)}</b></div>
            <div><span class="meta-label">Profit margin</span><b>${pct(base.margin)}</b></div>
            <div><span class="meta-label">Return (IRR)</span><b>${pct(base.irr)}</b></div>
          </div>
          <div class="lp-block">
            <p class="meta-label">What-ifs: return (IRR)</p>
            ${scen.map(s => `<div class="lp-scen"><span>${s.n}</span><div class="bar"><div class="bar-fill ${s.r.irr < proposed.assumptions.hurdle ? 'below' : 'new'}" style="width:${s.r.irr / 0.25 * 100}%"></div></div><b>${pct(s.r.irr)}</b></div>`).join('')}
          </div>
        </div>
        <figcaption class="tiny subtle">Fictional demonstration projects. Figures are calculated by SiteSense from that data and are not real project records.</figcaption>
      </figure>
    </div>
  </section>

  <section class="l-section" id="features">
    <div class="l-wrap">
      <div class="l-head"><p class="l-eyebrow">What SiteSense does</p><h2>Turn past projects into a check on the next budget.</h2><p class="l-sub">Most developers keep budgets and actual costs in spreadsheets that are rarely compared once a project closes. SiteSense brings them together so each new estimate is reviewed against what really happened.</p></div>
      <div class="l-features">
        ${[
          ['Historical project cost analysis', 'Import budgets and actual costs from the spreadsheets you already keep, mapped to standard cost categories so projects can be compared.'],
          ['Estimated versus actual cost', 'See original estimate, revised budget, committed cost, spend to date and final or forecast cost side by side, with variance in rupees and percent.'],
          ['Cost overrun analysis', 'Record why each variance happened, what evidence supports it and whether it is confirmed, then see which reasons recur across projects.'],
          ['Benchmarking against comparable projects', 'Compare a proposed development with completed projects of similar type, size and location, with the basis of every comparison shown.'],
          ['Future project cost estimation', 'Set each category’s estimate with historical references beside it, see where past projects overran, and record what your estimate is based on.'],
          ['Profitability and scenario analysis', 'Calculate projected revenue, profit, margin and return on cost, and test cost increases, delays, lower revenue or higher financing costs.'],
        ].map(([t, d], i) => `<article class="l-feature"><span class="l-num">${String(i + 1).padStart(2, '0')}</span><h3>${t}</h3><p>${d}</p></article>`).join('')}
      </div>
    </div>
  </section>

  <section class="l-section l-alt" id="how">
    <div class="l-wrap">
      <div class="l-head"><p class="l-eyebrow">How it works</p><h2>From spreadsheets to a reviewed budget in four steps.</h2></div>
      <ol class="l-steps">
        <li><b>Import your history</b><p>Upload Excel or CSV files with budgets and actual costs. Map the columns, standardise category names and review flagged rows before anything is saved.</p></li>
        <li><b>Understand the variances</b><p>See which categories ran over, by how much, and record the reason for each, marked confirmed, under investigation or unknown.</p></li>
        <li><b>Benchmark the new project</b><p>Choose which completed projects are comparable. SiteSense shows their cost per sq ft and past overruns for every category.</p></li>
        <li><b>Set and test the budget</b><p>Adjust each estimate with the evidence beside it, then check profit, margin and returns under the scenarios you define.</p></li>
      </ol>
    </div>
  </section>

  <section class="l-section" id="principles">
    <div class="l-wrap l-principles">
      <div class="l-head"><p class="l-eyebrow">Built for financial decisions</p><h2>Transparent by design.</h2></div>
      <ul class="l-trust">
        <li><b>Every number is traceable.</b> Variances use stated formulas, and each benchmark shows which projects it came from and how they differ.</li>
        <li><b>Missing data stays missing.</b> Blank or invalid values are flagged, never treated as zero, and final costs are shown only when every category is covered.</li>
        <li><b>Reasons are recorded, not assumed.</b> SiteSense does not infer causes from correlations. Unverified reasons are labelled as such.</li>
        <li><b>Your data is yours.</b> Projects are stored in your private account; only you can see them. Spreadsheets are read in your browser, and you can export or delete everything at any time. <a class="link" href="#/privacy">Privacy notice</a></li>
      </ul>
    </div>
  </section>

  <section class="l-cta-band">
    <div class="l-wrap l-cta-inner">
      <h2>See what your last projects can teach the next one.</h2>
      <p>Try the sample projects in 30 seconds, or create a free account and upload your own cost history. Free during the pilot.</p>
      <div class="l-cta"><a class="btn btn-light btn-lg" href="#/demo">Try the sample projects</a><a class="btn btn-ghost-light btn-lg" href="#/signin">Create a free account</a></div>
    </div>
  </section>`;
}

// Privacy notice (public). Plain statement of what is collected, where it goes and how to remove it.
function renderPrivacy() {
  $('#landing').innerHTML = `
  <section class="l-section">
    <div class="l-wrap prose privacy">
      <p class="l-eyebrow">Privacy notice</p>
      <h1>How SiteSense handles your data</h1>
      <p class="muted">Last updated 23 October 2026. SiteSense is a pilot product built for an AI hackathon.</p>
      <h2>What we collect</h2>
      <ul>
        <li><b>Your account:</b> name and email address (required), and company, phone and office address only if you add them in Settings.</li>
        <li><b>Your project data:</b> the projects, cost figures, reasons and assumptions you enter or import. The spreadsheet file itself is read in your browser and is never uploaded; only the cost lines you choose to import are saved.</li>
        <li><b>Assistant questions:</b> when you use the assistant, your question and a summary of your own projects are sent to answer it. Free-text notes are not included.</li>
      </ul>
      <h2>Who processes it</h2>
      <ul>
        <li><b>Supabase</b> stores your account and projects and handles sign-in. Row level security means each account can only read its own rows.</li>
        <li><b>Vercel</b> hosts the website.</li>
        <li><b>Google (Gemini)</b> generates assistant answers, only when you ask a question. It does not receive your profile details.</li>
      </ul>
      <p>These providers may process data outside India. We don’t sell your data or use it for advertising.</p>
      <h2>Your choices</h2>
      <ul>
        <li>Export all your projects at any time from <b>Settings → Export workspace</b>.</li>
        <li>Delete your account and every project in it from <b>Settings → Delete my account</b>.</li>
        <li>Signing out removes your projects and assistant chat from that browser; they stay in your account.</li>
        <li>On a shared computer, tick “This is a shared computer” when you sign in to be signed out after 30 minutes without activity.</li>
      </ul>
      <h2>Sample data</h2>
      <p>Projects labelled “Demo” are fictional and illustrative. They are not records from any real developer.</p>
      <div class="l-cta mt"><a class="btn btn-primary" href="#/signin">Create a free account</a><a class="btn btn-secondary" href="#/">Back to home</a></div>
    </div>
  </section>`;
}
