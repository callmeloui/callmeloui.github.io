/* ==========================================================================
   Leonard Engmann — callmeloui.github.io interactive renderer
   Zero dependencies; renders homepage and printable CV from ./data.json
   ========================================================================== */

(function () {
  "use strict";

  const state = {
    data: null,
    activeStrand: "all",
    activeType: "all",
  };

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, val] of Object.entries(attrs)) {
      if (val === undefined || val === null) continue;
      if (key === "className") {
        node.className = val;
      } else if (key === "text") {
        node.textContent = val;
      } else if (key === "html") {
        node.innerHTML = val;
      } else if (key.startsWith("on") && typeof val === "function") {
        node.addEventListener(key.slice(2).toLowerCase(), val);
      } else {
        node.setAttribute(key, val);
      }
    }
    for (const child of Array.isArray(children) ? children : [children]) {
      if (child === null || child === undefined) continue;
      node.appendChild(
        typeof child === "string" ? document.createTextNode(child) : child
      );
    }
    return node;
  }

  function strandMap(data) {
    const map = {};
    for (const s of data.strands || []) {
      map[s.id] = s;
    }
    return map;
  }

  function tagClassForAccent(accent) {
    if (accent === "teal") return "tag tag-teal";
    if (accent === "rust") return "tag tag-rust";
    if (accent === "steel") return "tag tag-steel";
    return "tag";
  }

  function formatAuthors(authorsStr) {
    const frag = document.createDocumentFragment();
    const parts = (authorsStr || "").split(/(Leonard Engmann)/g);
    for (const part of parts) {
      if (part === "Leonard Engmann") {
        frag.appendChild(el("strong", { text: part }));
      } else if (part) {
        frag.appendChild(document.createTextNode(part));
      }
    }
    return frag;
  }

  function formatSyncDate(isoStr) {
    if (!isoStr) return "AUTO-SYNCED VIA RSS";
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "AUTO-SYNCED VIA RSS";
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).toUpperCase();
  }

  function countItemsForStrand(data, strandId) {
    const worksCount = (data.works || []).filter(
      (w) => w.status !== "draft" && w.strand === strandId
    ).length;
    const writingCount = (data.writing?.posts || []).filter(
      (p) => p.strand === strandId
    ).length;
    return worksCount + writingCount;
  }

  /* ========================================================================
     Homepage Renderers
     ======================================================================== */
  function renderHero(data) {
    const { profile, meta } = data;
    const kicker = document.getElementById("hero-kicker");
    const nameEl = document.getElementById("hero-name");
    const taglineEl = document.getElementById("hero-tagline");
    const actionsEl = document.getElementById("hero-actions");
    const bioEl = document.getElementById("bio-copy");
    const syncEl = document.getElementById("meta-sync-date");
    const updatedEl = document.getElementById("meta-updated");

    if (kicker) kicker.textContent = `${profile.affiliation} · ${profile.location}`;
    if (nameEl) nameEl.textContent = profile.name;
    if (taglineEl) taglineEl.textContent = profile.tagline;
    if (syncEl) syncEl.textContent = formatSyncDate(meta?.substack_synced_at_utc);
    if (updatedEl && meta?.last_updated) {
      updatedEl.textContent = meta.last_updated.toUpperCase();
    }

    if (actionsEl) {
      actionsEl.innerHTML = "";
      actionsEl.appendChild(
        el(
          "a",
          {
            href: "https://callmeloui.github.io/dulling-index/",
            target: "_blank",
            rel: "noopener",
            className: "btn btn-primary",
          },
          [el("span", { text: "The Dulling Index" }), el("span", { className: "arrow", text: "↗" })]
        )
      );

      for (const link of profile.links || []) {
        const isMail = link.url.startsWith("mailto:");
        actionsEl.appendChild(
          el(
            "a",
            {
              href: link.url,
              target: isMail ? undefined : "_blank",
              rel: isMail ? undefined : "noopener",
              className: "btn",
            },
            [
              el("span", { text: link.label }),
              el("span", { className: "arrow", text: isMail ? "✉" : "↗" }),
            ]
          )
        );
      }

      actionsEl.appendChild(
        el(
          "a",
          {
            href: "./cv.html",
            className: "btn btn-mono",
          },
          [el("span", { text: "CV / Print PDF" }), el("span", { className: "arrow", text: "↗" })]
        )
      );
    }

    if (bioEl) {
      bioEl.innerHTML = "";
      for (const paragraph of profile.bio || []) {
        bioEl.appendChild(el("p", { text: paragraph }));
      }
    }
  }

  function renderStrands(data) {
    const grid = document.getElementById("strands-grid");
    if (!grid) return;
    grid.innerHTML = "";

    for (const strand of data.strands || []) {
      const isActive = state.activeStrand === strand.id;
      const total = countItemsForStrand(data, strand.id);

      const card = el(
        "button",
        {
          type: "button",
          className: `strand-card${isActive ? " is-active" : ""}`,
          "data-strand": strand.id,
          "data-accent": strand.accent,
          "aria-pressed": String(isActive),
          onClick: () => {
            state.activeStrand = state.activeStrand === strand.id ? "all" : strand.id;
            renderStrands(state.data);
            renderWorks(state.data);
            renderWriting(state.data);
            if (state.activeStrand !== "all") {
              const target = document.getElementById("works");
              if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
            }
          },
        },
        [
          el("div", { className: "strand-top" }, [
            el("span", { className: "strand-num", text: `STRAND ${strand.number}` }),
            el("span", { className: "strand-count", text: `${total} item${total === 1 ? "" : "s"}` }),
          ]),
          el("h3", { className: "strand-title", text: strand.title }),
          el("p", { className: "strand-question", text: strand.question }),
          el("p", { className: "strand-summary", text: strand.summary }),
          el("div", { className: "strand-action" }, [
            el("span", { text: isActive ? "Filtered below" : "Filter this strand" }),
            el("span", { text: isActive ? "×" : "↓" }),
          ]),
        ]
      );
      grid.appendChild(card);
    }
  }

  function renderFeatured(data) {
    const container = document.getElementById("featured-card");
    const feat = data.featured_artifact;
    if (!container || !feat) return;
    container.innerHTML = "";

    const left = el("div", {}, [
      el("div", { className: "featured-kicker", text: feat.kicker }),
      el("h2", { id: "featured-heading", className: "featured-title", text: feat.title }),
      el("p", { className: "featured-subtitle", text: feat.subtitle }),
      el("p", { className: "featured-desc", text: feat.description }),
      el(
        "div",
        { className: "featured-links" },
        (feat.links || []).map((lnk) =>
          el(
            "a",
            {
              href: lnk.url,
              target: "_blank",
              rel: "noopener",
              className: lnk.style === "primary" ? "btn btn-primary" : "btn",
            },
            [el("span", { text: lnk.label }), el("span", { className: "arrow", text: "↗" })]
          )
        )
      ),
    ]);

    const right = el("div", { className: "featured-panel" }, [
      el("div", { className: "featured-panel-title", text: "Live Tracker Specs" }),
      el(
        "div",
        { className: "featured-stats" },
        (feat.stats || []).map((s) =>
          el("div", { className: "stat-row" }, [
            el("span", { className: "stat-label", text: s.label }),
            el("span", { className: "stat-value", text: s.value }),
          ])
        )
      ),
    ]);

    container.appendChild(left);
    container.appendChild(right);
  }

  function renderWorks(data) {
    const list = document.getElementById("works-list");
    const statusText = document.getElementById("filter-status-text");
    const resetBtn = document.getElementById("reset-strand-btn");
    if (!list) return;

    const strands = strandMap(data);
    const visible = (data.works || []).filter((item) => {
      if (item.status === "draft") return false;
      if (state.activeStrand !== "all" && item.strand !== state.activeStrand) return false;
      if (state.activeType !== "all" && item.type !== state.activeType) return false;
      return true;
    });

    if (statusText) {
      const strandLabel =
        state.activeStrand === "all"
          ? "all strands"
          : strands[state.activeStrand]?.short_label || state.activeStrand;
      statusText.textContent = `${visible.length} item${visible.length === 1 ? "" : "s"} · ${strandLabel}`;
    }
    if (resetBtn) {
      resetBtn.style.display = state.activeStrand === "all" ? "none" : "inline";
    }

    list.innerHTML = "";
    if (!visible.length) {
      list.appendChild(
        el("div", {
          className: "empty-state",
          text: "No items match this strand and category combination.",
        })
      );
      return;
    }

    for (const item of visible) {
      const strand = strands[item.strand];
      const isForthcoming = item.status === "forthcoming" || item.status === "working";

      const metaRow = el("div", { className: "work-meta" }, [
        strand
          ? el("span", {
              className: tagClassForAccent(strand.accent),
              text: strand.short_label,
            })
          : null,
        el("span", { className: "tag", text: item.status_label || item.type }),
        el("span", { className: "work-date", text: item.date_display || String(item.year || "") }),
      ]);

      const actions = el("div", { className: "work-actions" });
      for (const lnk of item.links || []) {
        actions.appendChild(
          el(
            "a",
            {
              href: lnk.url,
              target: "_blank",
              rel: "noopener",
              className: "chip-link",
            },
            [el("span", { text: lnk.label }), el("span", { text: "↗" })]
          )
        );
      }

      if (item.bibtex) {
        const copyBtn = el("button", {
          type: "button",
          className: "chip-link",
          text: "Copy BibTeX",
          onClick: async () => {
            try {
              await navigator.clipboard.writeText(item.bibtex);
              copyBtn.textContent = "Copied BibTeX ✓";
              copyBtn.classList.add("is-copied");
              setTimeout(() => {
                copyBtn.textContent = "Copy BibTeX";
                copyBtn.classList.remove("is-copied");
              }, 2000);
            } catch {
              copyBtn.textContent = "See BibTeX below";
            }
          },
        });
        actions.appendChild(copyBtn);
      }

      const cardChildren = [
        metaRow,
        el("h3", { className: "work-title", text: item.title }),
        item.authors ? el("p", { className: "work-authors" }, [formatAuthors(item.authors)]) : null,
        item.venue ? el("p", { className: "work-venue", text: item.venue }) : null,
        el("p", { className: "work-summary", text: item.summary }),
        actions.childNodes.length ? actions : null,
      ];

      if (item.abstract || item.bibtex) {
        const detailsChildren = [
          el("summary", {}, [
            el("span", { className: "chevron", text: "▸" }),
            el("span", {
              text: item.abstract && item.bibtex ? "Abstract & BibTeX" : item.abstract ? "Abstract" : "BibTeX",
            }),
          ]),
        ];
        if (item.abstract) {
          detailsChildren.push(el("div", { className: "abstract-body", text: item.abstract }));
        }
        if (item.bibtex) {
          detailsChildren.push(el("pre", { className: "bibtex-pre", text: item.bibtex }));
        }
        cardChildren.push(el("details", { className: "work-details" }, detailsChildren));
      }

      list.appendChild(
        el(
          "article",
          { className: `work-card${isForthcoming ? " is-forthcoming" : ""}` },
          cardChildren
        )
      );
    }
  }

  function renderWriting(data) {
    const descEl = document.getElementById("substack-description");
    const ctaEl = document.getElementById("substack-cta");
    const list = document.getElementById("writing-list");
    if (!list) return;

    const writing = data.writing || {};
    const strands = strandMap(data);

    if (descEl) descEl.textContent = writing.substack_description || "";
    if (ctaEl && writing.substack_url) ctaEl.setAttribute("href", writing.substack_url);

    const posts = (writing.posts || []).filter((p) => {
      if (state.activeStrand === "all") return true;
      return p.strand === state.activeStrand;
    });

    list.innerHTML = "";
    if (!posts.length) {
      list.appendChild(
        el("div", {
          className: "empty-state",
          style: "margin-top:0.75rem;",
          text: "No essays tagged under this strand yet. Clear the strand filter to see all Substack and policy pieces.",
        })
      );
      return;
    }

    for (const post of posts) {
      const strand = strands[post.strand];
      const row = el("article", { className: "writing-item" }, [
        el("div", { className: "writing-date", text: post.date_display || post.date }),
        el("div", { className: "writing-body" }, [
          el("div", { className: "writing-badges" }, [
            el("span", {
              className: strand ? tagClassForAccent(strand.accent) : "tag",
              text: post.source_label || "Substack",
            }),
            post.language ? el("span", { className: "tag", text: post.language }) : null,
          ]),
          el(
            "a",
            {
              href: post.url,
              target: "_blank",
              rel: "noopener",
              className: "writing-title",
            },
            [
              post.title,
              el("span", { className: "writing-arrow", "aria-hidden": "true", text: "\u00A0↗" }),
            ]
          ),
          el("p", { className: "writing-excerpt", text: post.description }),
        ]),
      ]);
      list.appendChild(row);
    }
  }

  function renderEmbeddedCV(data) {
    const grid = document.getElementById("cv-grid");
    if (!grid || !data.cv) return;
    grid.innerHTML = "";

    const { education, experience, teaching, skills } = data.cv;

    // Education
    grid.appendChild(
      el("div", { className: "cv-group" }, [
        el("h3", { className: "cv-group-title", text: "Education" }),
        el(
          "div",
          { className: "cv-entries" },
          (education || []).map((ed) =>
            el("div", { className: "cv-entry" }, [
              el("div", { className: "cv-period", text: ed.period }),
              el("div", {}, [
                el("h4", { className: "cv-role", text: ed.degree }),
                el("div", { className: "cv-org", text: ed.institution }),
                ed.details ? el("p", { className: "cv-text", text: ed.details }) : null,
              ]),
            ])
          )
        ),
      ])
    );

    // Research & Industry Experience
    grid.appendChild(
      el("div", { className: "cv-group" }, [
        el("h3", { className: "cv-group-title", text: "Research & Industry Experience" }),
        el(
          "div",
          { className: "cv-entries" },
          (experience || []).map((exp) =>
            el("div", { className: "cv-entry" }, [
              el("div", { className: "cv-period", text: exp.period }),
              el("div", {}, [
                el("h4", { className: "cv-role", text: exp.role }),
                el("div", {
                  className: "cv-org",
                  text: exp.location ? `${exp.organization} · ${exp.location}` : exp.organization,
                }),
                exp.bullets?.length
                  ? el(
                      "ul",
                      { className: "cv-bullets" },
                      exp.bullets.map((b) => el("li", { text: b }))
                    )
                  : null,
              ]),
            ])
          )
        ),
      ])
    );

    // Teaching & Skills combined neatly
    const teachingSkillsChildren = [];
    if (teaching?.length) {
      teachingSkillsChildren.push(
        el("h3", { className: "cv-group-title", text: "Teaching" }),
        el(
          "div",
          { className: "cv-entries", style: "margin-bottom:1.5rem;" },
          teaching.map((t) =>
            el("div", { className: "cv-entry" }, [
              el("div", { className: "cv-period", text: t.period }),
              el("div", {}, [
                el("h4", { className: "cv-role", text: t.role }),
                el("div", { className: "cv-org", text: t.organization }),
                el("p", { className: "cv-text", text: t.details }),
              ]),
            ])
          )
        )
      );
    }

    if (skills) {
      teachingSkillsChildren.push(
        el("h3", { className: "cv-group-title", text: "Technical Skills & Languages" }),
        el("div", { className: "skills-rows" }, [
          el("div", { className: "skills-row" }, [
            el("div", { className: "cv-period", text: "Technical" }),
            el(
              "div",
              { className: "skill-tags" },
              (skills.technical || []).map((s) => el("span", { className: "tag", text: s }))
            ),
          ]),
          el("div", { className: "skills-row" }, [
            el("div", { className: "cv-period", text: "Languages" }),
            el(
              "div",
              { className: "skill-tags" },
              (skills.languages || []).map((l) => el("span", { className: "tag", text: l }))
            ),
          ]),
        ])
      );
    }

    grid.appendChild(el("div", { className: "cv-group" }, teachingSkillsChildren));
  }

  function renderFooter(data) {
    const container = document.getElementById("footer-links");
    if (!container) return;
    container.innerHTML = "";
    for (const link of data.profile?.links || []) {
      const isMail = link.url.startsWith("mailto:");
      container.appendChild(
        el("a", {
          href: link.url,
          target: isMail ? undefined : "_blank",
          rel: isMail ? undefined : "noopener",
          text: link.label,
        })
      );
    }
    container.appendChild(
      el("a", {
        href: "./data.json",
        target: "_blank",
        rel: "noopener",
        text: "data.json",
      })
    );
  }

  /* ========================================================================
     Standalone Printable CV Page (cv.html)
     ======================================================================== */
  function renderStandaloneCV(data) {
    const sheet = document.getElementById("cv-sheet");
    if (!sheet) return;
    const { profile, works, writing, cv } = data;
    sheet.innerHTML = "";

    const header = el("header", { className: "cv-sheet-header" }, [
      el("div", {}, [
        el("h1", { className: "cv-sheet-name", text: profile.name }),
        el("p", { className: "cv-sheet-role", text: profile.role }),
        el("p", {
          className: "cv-sheet-role",
          style: "font-size:0.82rem;margin-top:0.2rem;",
          text: `${profile.affiliation} · ${profile.location}`,
        }),
      ]),
      el(
        "div",
        { className: "cv-sheet-links" },
        [
          el("a", { href: "https://callmeloui.github.io", text: "callmeloui.github.io" }),
          ...(profile.links || []).map((l) =>
            el("a", {
              href: l.url,
              target: l.url.startsWith("mailto:") ? undefined : "_blank",
              rel: l.url.startsWith("mailto:") ? undefined : "noopener",
              text: `${l.label}: ${l.handle}`,
            })
          ),
        ]
      ),
    ]);
    sheet.appendChild(header);

    // Profile summary
    sheet.appendChild(
      el("section", { className: "cv-sheet-section" }, [
        el("h2", { className: "cv-sheet-h2", text: "Profile" }),
        el("p", {
          className: "cv-text",
          text: (profile.bio || []).join(" "),
        }),
      ])
    );

    // Publications & Research Artifacts
    const pubs = (works || []).filter((w) => w.status !== "draft" && (w.type === "paper" || w.type === "artifact"));
    sheet.appendChild(
      el("section", { className: "cv-sheet-section" }, [
        el("h2", { className: "cv-sheet-h2", text: "Publications & Research Artifacts" }),
        el(
          "div",
          { className: "cv-entries" },
          pubs.map((p) =>
            el("div", { className: "cv-entry" }, [
              el("div", { className: "cv-period", text: p.date_display || String(p.year) }),
              el("div", {}, [
                el("h3", { className: "cv-role", text: p.title }),
                el("div", { className: "cv-org" }, [
                  formatAuthors(p.authors),
                  document.createTextNode(p.venue ? ` · ${p.venue}` : ""),
                ]),
                el("p", { className: "cv-text", text: p.summary }),
              ]),
            ])
          )
        ),
      ])
    );

    // Education
    sheet.appendChild(
      el("section", { className: "cv-sheet-section" }, [
        el("h2", { className: "cv-sheet-h2", text: "Education" }),
        el(
          "div",
          { className: "cv-entries" },
          (cv.education || []).map((ed) =>
            el("div", { className: "cv-entry" }, [
              el("div", { className: "cv-period", text: ed.period }),
              el("div", {}, [
                el("h3", { className: "cv-role", text: ed.degree }),
                el("div", { className: "cv-org", text: ed.institution }),
                el("p", { className: "cv-text", text: ed.details }),
              ]),
            ])
          )
        ),
      ])
    );

    // Experience
    sheet.appendChild(
      el("section", { className: "cv-sheet-section" }, [
        el("h2", { className: "cv-sheet-h2", text: "Research & Industry Experience" }),
        el(
          "div",
          { className: "cv-entries" },
          (cv.experience || []).map((exp) =>
            el("div", { className: "cv-entry" }, [
              el("div", { className: "cv-period", text: exp.period }),
              el("div", {}, [
                el("h3", { className: "cv-role", text: exp.role }),
                el("div", {
                  className: "cv-org",
                  text: exp.location ? `${exp.organization} · ${exp.location}` : exp.organization,
                }),
                el(
                  "ul",
                  { className: "cv-bullets" },
                  (exp.bullets || []).map((b) => el("li", { text: b }))
                ),
              ]),
            ])
          )
        ),
      ])
    );

    // Teaching & Selected Writing
    sheet.appendChild(
      el("section", { className: "cv-sheet-section" }, [
        el("h2", { className: "cv-sheet-h2", text: "Teaching & Public Writing" }),
        el("div", { className: "cv-entries" }, [
          ...(cv.teaching || []).map((t) =>
            el("div", { className: "cv-entry" }, [
              el("div", { className: "cv-period", text: t.period }),
              el("div", {}, [
                el("h3", { className: "cv-role", text: `${t.role}, ${t.organization}` }),
                el("p", { className: "cv-text", text: t.details }),
              ]),
            ])
          ),
          ...(writing?.posts || []).slice(0, 3).map((post) =>
            el("div", { className: "cv-entry" }, [
              el("div", { className: "cv-period", text: post.date_display || post.date }),
              el("div", {}, [
                el("h3", { className: "cv-role", text: post.title }),
                el("div", { className: "cv-org", text: post.source_label }),
                el("p", { className: "cv-text", text: post.description }),
              ]),
            ])
          ),
        ]),
      ])
    );

    // Skills
    sheet.appendChild(
      el("section", { className: "cv-sheet-section" }, [
        el("h2", { className: "cv-sheet-h2", text: "Skills & Languages" }),
        el("div", { className: "skills-rows" }, [
          el("div", { className: "skills-row" }, [
            el("div", { className: "cv-period", text: "Technical" }),
            el("div", { className: "cv-text", text: (cv.skills?.technical || []).join(", ") }),
          ]),
          el("div", { className: "skills-row" }, [
            el("div", { className: "cv-period", text: "Languages" }),
            el("div", { className: "cv-text", text: (cv.skills?.languages || []).join(" · ") }),
          ]),
        ]),
      ])
    );

    const printBtn = document.getElementById("btn-print-cv");
    if (printBtn) {
      printBtn.addEventListener("click", () => window.print());
    }
  }

  /* ========================================================================
     Wiring & Boot
     ======================================================================== */
  function wireFilters() {
    const typeButtons = document.querySelectorAll("#type-filters .filter-btn");
    typeButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeType = btn.getAttribute("data-type") || "all";
        typeButtons.forEach((b) => b.classList.toggle("is-active", b === btn));
        renderWorks(state.data);
      });
    });

    const resetBtn = document.getElementById("reset-strand-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        state.activeStrand = "all";
        renderStrands(state.data);
        renderWorks(state.data);
        renderWriting(state.data);
      });
    }
  }

  async function init() {
    try {
      const resp = await fetch("./data.json", { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      state.data = await resp.json();

      if (document.body.getAttribute("data-page") === "cv") {
        renderStandaloneCV(state.data);
      } else {
        renderHero(state.data);
        renderStrands(state.data);
        renderFeatured(state.data);
        renderWorks(state.data);
        renderWriting(state.data);
        renderEmbeddedCV(state.data);
        renderFooter(state.data);
        wireFilters();
      }
    } catch (err) {
      const banner = document.getElementById("data-error-banner");
      if (banner) {
        banner.textContent = `Could not load site/data.json (${err.message}). If previewing locally, serve site/ via python3 -m http.server -d site 8000.`;
        banner.classList.add("is-visible");
      }
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
