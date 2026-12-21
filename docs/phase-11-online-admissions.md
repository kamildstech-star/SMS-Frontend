# Phase 11 online admissions UI

- Public entry: `/apply`. Families choose an offered academic year and grade,
  provide student and guardian details, and upload the server's requested files.
  They do not choose a section, reserve a seat, or get a student account.
- The reference and private tracking key are shown on the receipt. The page
  holds the submitted details, files, retry identifier and receipt only while
  needed in memory; it does not persist them in browser storage. Status sends
  both receipt values in a request body, not a link. The server is authoritative
  for review or enrollment.
- Staff: use **Admissions → Online applications**. Admission permissions gate
  the page and the API; document permissions gate private downloads and
  transfer of supplied files. Staff choose the actual section/start date and
  send the intake to the existing admission review workflow. This operation
  does not enroll the student; use the existing staff workflow for approval.
- Use fictional information and sample files in a test school. Check missing
  files, retry on an unconfirmed response, successful receipt, unrelated
  tracking proof rejection, mobile layout, and staff handoff. No payment is
  initiated by the online admission UI.
