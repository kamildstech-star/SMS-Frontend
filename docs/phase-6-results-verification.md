# Phase 6 verification: historical report cards

In Exams and results, open an exam with two published revisions. Use **Published revision**
to view an earlier official result and its subject performance. The result and the private
PDF use the revision returned by the results API, not the exam's latest revision metadata.
Each PDF name includes its revision. A draft correction never appears in the picker.
Student history still shows the latest revision per exam and links to the revision-aware view.

Synthetic check: scores of 80, 92, 85 and 78 yields 335/400 (83.75%).
Correct the first mark to 68, submit, and publish after a different authorized reviewer
approves. The staff view and downloaded PDFs should then match r1 (335/400, 83.75%)
or r2 (323/400, 80.75%). Do not use real student data for this check.

In Promotions, the placement list is limited to the next academic year identified by
the server. Do not infer grade order from names or codes. Review the school's approved
grade progression before confirming a move. Graduation does not need a destination.
