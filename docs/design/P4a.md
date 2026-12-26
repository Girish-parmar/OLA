# P4a low-level design: design system and public pages

Scope: shared components, site header and footer, home, catalogue, course page, about, contact, 404, 500 and maintenance pages.
Built later, in the task that owns the data: verify certificate (P12a), legal links (P20a), reviews and testimonials (P11, real ones only), creator pages and spotlight (P5), sitemap and robots (P5), working Buy button (P13a), Pricing (R3).

## Visual idea
Every course looks like a school exercise book: a coloured cover with a white name label. A margin rule runs beside the home page heading and messages. Ruled lines are decoration only and never sit behind text. Only the frozen tokens are used. Light and dark follow the device setting.

## Data added
| Table | Column | Rule |
| --- | --- | --- |
| course_versions | subtitle | empty or 2 to 200 characters |
| course_versions | description | empty or up to 5,000 characters, plain text |
| course_versions | level | beginner, intermediate, advanced, all_levels |
| course_versions | language | two-letter code, default en |
| courses | is_featured | true or false; set by staff once P25a exists |

## Reads (row-level security still applies)
| Function | Input | Output |
| --- | --- | --- |
| `catalogue_search` | filters below | course cards and total |
| `course_detail` | slug | one published course with its syllabus, or nothing |

Both return published courses only, even to the course's own creator. The creator's name comes from a helper that answers only for published courses; no other profile field is exposed.

## URL filters on /courses
| Name | Allowed | If wrong |
| --- | --- | --- |
| q | up to 100 characters, trimmed | ignored |
| category | slug format | ignored |
| level | the four levels | ignored |
| language | en, hi | ignored |
| price | free, paid | ignored |
| rating | 3, 4 (and above) | ignored |
| sort | newest, price_low, price_high, rating | newest |
| page | 1 to 1,000 | 1 |

Page size is 20. The form works without JavaScript.

## Screen states
| Screen | Loading | Empty | Error |
| --- | --- | --- | --- |
| Home | pre-rendered | sections without data are left out | error page |
| Catalogue | button shows progress | message with a clear-filters link | error page |
| Course | pre-rendered | 404 | error page |

Permission-denied and success messages use the same shared component, first needed in P7.

## Tests
Filters reject bad values; search text with % and _ is literal; drafts never appear; price and paging correct; real 404 status; no sideways scroll at 360 px; accessibility scan in light and dark; keyboard use of dialog, tabs and uploader; Lighthouse accessibility and SEO 90+.
