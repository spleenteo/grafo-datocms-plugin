# Changelog

What changed in Grafo, by version. Newest first; each entry links the work and the decisions behind it.

## v1.2.0 — 2026-12-09 — Built on the DatoCMS plugin SDK 3 and react-ui 3

Grafo uses the components of the DatoCMS interface, in the light and in the dark theme. Configurations and saved filters from 1.1.0 still load.

- **Dependencies**: datocms-plugin-sdk 3.0.0 and datocms-react-ui 3.1.0. The tab icon is the Lucide `network` icon, since SDK 3 takes Lucide names.
- **Controls**: zoom, fit and rearrange are icon buttons with tooltips; the distance slider is a react-ui range input; the label modes and the relation directions are segmented controls; the config screen uses one multi-select per setting.
- **Filters**: status and relation-field chips are toggle buttons, with counts and targets in their tooltips. The Model and Records sort and the Relation fields section use react-ui buttons and chevrons.
- **Inspector and search**: relation rows and search results are react-ui row lists. A row hidden by the filters is dimmed and opens the record.
- **Labels**: the label modes have a visible "Labels" caption and a tooltip that explains Smart, All and On focus.
- **Empty canvas**: when "Hide orphans" alone empties the canvas, a message gives the number of hidden records and a Show orphans button.
- **Help**: the shortcuts are an info list with the keys on the right.

---

## v1.1.0 — 2026-10-19 — Usable on large projects

Grafo stays readable on projects with thousands of records and dozens of models: a calmer canvas, findable models and relation fields, and a starting point that doesn't draw everything.

- **Canvas**: hover takes effect after a short pause and doesn't dim large graphs; labels, strokes and arrows keep their screen size when zooming in; Smart labels at most 40 records plus the focus and 20 of its neighbours.
- **Selection**: a selected record shows only its neighbourhood; deselecting brings the same view back.
- **Models list**: search, sort by name or record count, first 10 rows plus every enabled model.
- **Relation fields**: one field per model, named by its label and its target models, grouped by model; incoming fields of models outside the selection are listed too. Filters saved by 1.0.0 still load.
- **Large projects**: above 1500 records Grafo opens on the starting models without orphans, or on an empty canvas with a centred search over records and models. Orphans start hidden when they are more than half the records.
- **Work**: `large-projects`

---

## v1.0.0 — 2026-10-18 — First release: record relations as an interactive graph

Grafo adds a tab to the DatoCMS main navigation that draws the records of a project and the links between them as a force-directed graph. It loads only what the current role can read.

- **Graph**: one node per record, coloured by model and sized by relations. Edges come from link fields, Structured Text, Modular Content, single blocks and nested blocks, and from the tree parent.
- **Filters**: by model, status and relation field. Relations outside the selection can be shown in either direction, orphans can be hidden, and a model can be isolated with a double-click. The editor's last filters are remembered per user.
- **Selection**: selecting a record expands the view with its relations and centres on it. The inspector shows the outgoing and incoming relations, the record's dates and creator, and an Open record button.
- **Search and view**: title search with a match count, three label modes, zoom, fit, rearrange layout, and an automatic node distance with a manual override. Reload keeps filters, selection and layout.
- **Configuration**: admins pick the starting models and the excluded models. The migrations model is excluded by default.
- **Access**: data is read through the CMA with the user's token, flat for full-read roles and nested for restricted ones, so a role never sees or downloads what it can't read.
- **Accessibility and theme**: keyboard navigation, a help modal with shortcuts, light and dark theme.
- **Work**: `grafo`
- **Decision**: [load records without nested](decisions-log/2026-10-18-load-records-without-nested.md)
- **Decision**: [nested listing for restricted roles](decisions-log/2026-10-18-nested-listing-for-restricted-roles.md)
- **Decision**: [block links attributed to the record field](decisions-log/2026-10-18-block-links-attributed-to-record-field.md)

---
