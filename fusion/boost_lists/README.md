# Phrase-boost word lists

Word lists for decode-time phrase boosting (one phrase per line, UTF-8). Boosting builds
a tree from the list on the fly inside the streaming decoder — no model file, no training
(see [`../../docs/SHALLOW_FUSION.md`](../../docs/SHALLOW_FUSION.md)).

| File | Provenance / use |
|---|---|
| `tvspeech_keywords.txt` | The **300 English code-switch terms extracted from the TVSpeech references** — the phrase-boost list used in the paper's steering evaluation (β=0.5), and the seed terms inserted into LLM-generated Thai carrier templates to build the in-domain n-gram corpus. Because the terms come from the benchmark references, this measures steering toward a *known* domain vocabulary (the intended customization setting). |
| `tvspeech_terms.txt` | The same domain terms in original casing with multi-word variants — a convenience list for experiments. |
| `example.txt` | A small starter list showing the format. |

To use your own vocabulary, pass any such file via
`rnnt_decoding.greedy.boosting_tree.key_phrases_file=<path>` (evaluation) or type the terms
directly into the demo's steering box.
