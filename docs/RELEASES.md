# RELEASES (task P2)

**Status: awaiting owner's approval** · 26 Dec 2026
Based on the frozen `DECISIONS.md` and TASK_PROMPTS P2. Tables are described in DECISIONS section 4, and costs with sources in section 11.

## Summary
| | Release 1: sell and learn | Release 2: assess and pay out | Release 3: grow |
| --- | --- | --- | --- |
| Purpose | Sign up, pay, learn, get a certificate | Exams, coupons, creator settlement | Subscriptions, campaigns, live classes |
| Tasks | P2 to P32a (26) | P17b to P32b (10) | P13b to P32c (11) |
| Planning size | 500 active learners, 100 course hours | 1,500 and 300 | 5,000 and 800 |
| Estimated monthly cost | about ₹13,300 | about ₹27,400 | about ₹88,100 |
| Payment fee | 2.36% of sales | 2.36% of sales | 2.36%, plus a subscription fee (sources disagree: 0.9% or 0.99%) |

Each release goes live before the next one starts.

## Release 1
**Included**
| Area | Screens |
| --- | --- |
| Public | Home, catalogue, course, creator, about, contact, verify certificate, legal pages, grievance officer, report content, error and maintenance pages |
| Sign-in | Sign up, sign in, reset password, two-step |
| Buying | Cart, checkout, payment result |
| Learner | Home, my courses, player (notes, Q&A, files), certificates, orders and invoices, wishlist, support, settings |
| Creator | Home, course builder, my courses, students, profile |
| Admin | Work queue, users and user detail, creators, course review, orders, refunds, tickets, legal, settings |
| SupAdmin | Overview, admins and roles, audit log, security, switches |

**Tables:** all of DECISIONS 4.2.
**Services:** Supabase, Vercel, video host (chosen in P9), Resend, Razorpay in test mode until launch, CAPTCHA, malware scanner, error and uptime monitoring.

**Built but switched off**, following the approved defaults
| Item | Why | Turned on when |
| --- | --- | --- |
| Under-18 sign-up and parental consent | Adults only in R1 | Lawyer approves the flow |
| Outside creator applications, KYC upload, creator earnings screen | Academy-owned courses only, so this personal data is not needed yet | CA confirms the tax treatment and you set the creator share |
| SMS sign-in codes | Needs DLT registration | Registration is complete |

**Not in Release 1:** exams, quizzes, assignments, coupons, payouts, social sharing buttons, DRM, subscriptions, live classes, international cards.

**Success measures**
| Measure | Target |
| --- | --- |
| Full journey on a 360 px phone: sign up, pay, learn, verify certificate | Works end to end |
| Payments matched to one order, enrolment and invoice | 100%, no duplicates |
| Ledger difference | Zero |
| Open critical or high security findings | None |
| Restore from backup | Performed and recorded |

## Release 2
**Adds**
| Area | Screens |
| --- | --- |
| Learner | Exams, exam taking, results, assignments, share buttons, notification channels |
| Creator | Question bank, exams, assignments and grading, earnings, statements |
| Admin | Exams, coupons, payouts, tax settings, agent desk, help articles, sales reports |

**Tables:** DECISIONS 4.3, R2 list.
**Services added:** SMS, WhatsApp (price NOT CHECKED), web push, Razorpay marketplace split (price not found).

**Success measures:** a disconnected exam resumes correctly; 500 students sit one exam with autosave; payouts reconcile to the paise; no marketing after opt-out.

## Release 3
**Adds**
| Area | Screens |
| --- | --- |
| Public | Pricing, campaign landing pages, live-class timetable |
| Learner | Subscription, referrals, live classes |
| Admin and organisations | Plans, affiliates, bundles, campaigns and banners, leads, broadcasts, social planner, batches, bulk seats, traffic reports |

**Tables:** DECISIONS 4.3, R3 list.
**Services added:** live-class provider and analytics (prices NOT CHECKED), official social network APIs.

**Success measures:** renewal succeeds and cancellation takes two clicks; every sale shows its source; a booked class sends its reminder and records attendance.

## What the cost estimate leaves out
- CAPTCHA, malware scanner, monitoring, domain, WhatsApp and live-class provider: NOT CHECKED.
- One-off work: lawyer, CA and independent penetration test. You need quotes.
- Extra database capacity as load grows, and tax on foreign services.

**Break-even illustration, not a forecast.** On a ₹999 course including GST (18% assumed, CA to confirm), about ₹823 remains after ₹152 GST and ₹23.58 payment fee. Release 1 running costs are covered by about 17 sales a month. The ₹999 price is only an example.

## Things only you can start
| Item | Needed before | Start |
| --- | --- | --- |
| Refund rule: days allowed and any progress limit (Q7) | P13a | Now |
| Business entity, PAN, GSTIN; invoice details with a CA | P13a | Now |
| Supabase account; I will say when to create projects | P3 staging | Soon |
| Domain name, logo if you want one | P4a | Soon |
| Video provider choice | P9 | I will compare them then |
| Razorpay account checks | P32a (test mode is enough before) | During P3 to P8 |
| Lawyer, grievance officer, penetration tester (Q9) | P32a | During P10 to P20 |
| DLT registration | SMS sign-in | When you want SMS |
