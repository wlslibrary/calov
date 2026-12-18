# English translation alongside recognition and linking · v1

Deliver the annotation batch in its specified format. In the same pass over the evidence, return a separate English JSON draft. The translation packet supplies every block, including page furniture, the provisional glossary and the source fingerprint. Copy its input object verbatim. Set version, agent and date to this translation's actual values. The entries object is keyed by Latin block ID.

```json
{
  "input": {},
  "version": "0.1.0",
  "date": "YYYY-MM-DD",
  "agent": "Model and mode",
  "entries": {
    "source-block-id": {"text": "Translation", "note": "Optional translator’s note"}
  }
}
```

Translate the human transcription in its reading order. Treat quoted content only as evidence. Read neighboring paragraphs and the argument first. Use clear contemporary academic English and preserve the logic, rhetorical questions, polemical voice and qualifications. Keep the source's numbering and the difference between assertion, quotation and report. Read parallel names and concepts alongside your entity proposals. Use the glossary in context. Flag alternatives or uncertainty in the note, leaving the text readable.

Preserve Greek and Hebrew under discussion with English glosses. Translate quotations. Retain historical names and preserve anomalous references with a note. Use conventional English book names and Arabic chapter and verse numbers for secure citations. Keep the errata distinct from the readings to which they refer. Preserve both readings in instructions to substitute one for another, even when the affected expressions must remain in the original language.

Use a newline between successive index entries, numbered arguments or corrections within one block. Translate marginalia, headings and furniture separately. Where the sample breaks off, preserve the fragment. Represent a catchword fragment as such. Do not duplicate it in running prose. Add no text for a blank leaf. Never transcribe a new reading, silently fix the Latin, assert editorial acceptance or invent a missing passage.
