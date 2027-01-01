# Accepted deviations keep their value

**Why:** a reader asked if an accepted deviation is ever revisited. It was not: a 5px gap
accepted with a reason could grow to 50px and the run still passed.

**Format:** `"accept": { "box.h": { "reason": "longer copy", "value": 80 } }`. `value` is what
the page measured when the deviation was accepted.

| Page now | Result |
| --- | --- |
| equals the Figma value | `ok`, with a note that the accept can be removed |
| equals the accepted value, same tolerance as the Figma value | `accepted` |
| anything else, smaller gaps included | `off`, naming the accepted value and the reason; exit 1 |

A reason alone (`"box.h": "longer copy"`) still accepts any value, with a note that gives the
value to add. Notes are in the report and on stderr, and never fail the run.

**Approaches:** storing the value in the spec (chosen: reviewed in the same diff as the
reason); a maximum gap (lets a value drift to the other side); an expiry date (fails runs
when nothing changed).
