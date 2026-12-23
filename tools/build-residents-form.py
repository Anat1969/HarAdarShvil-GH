"""The Excel form that residents of the bordering streets fill in.
Run from the root: python3 tools/build-residents-form.py
Reads tools/data/streets-rows.json (the rows of the page "רחובות גובלים", scraped from the built app) and public/docs/streets-map.png
(the map of that page), and writes public/docs/residents-form.xlsx. The form holds addresses only: no names are stored in the repo.
The page reads the columns by their headers; the order is id, street, number, corrected address, family, owner, phone, plot, built, flat, exposures, note."""
import json, re
from openpyxl import Workbook
from openpyxl.drawing.image import Image
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

rows = json.load(open('tools/data/streets-rows.json', encoding='utf-8'))
num = lambda r: int(re.search(r'\d+', r['no']).group()) if re.search(r'\d+', r['no']) else 999
rows.sort(key=lambda r: (r['street'] != 'מבוא הבוסתן', r['street'], num(r)))

wb = Workbook(); ws = wb.active; ws.title = 'טופס לדיירים'; ws.sheet_view.rightToLeft = True
HEAD = ['מזהה (לא לשנות)', 'רחוב', 'מספר בית', 'תיקון כתובת, אם צריך', 'שם המשפחה', 'שם הבעלים', 'טלפון', 'שטח מגרש, מ"ר', 'שטח בנוי, מ"ר', 'שטח הדירה, מ"ר',
        'כיווני אוויר', 'הערות', 'תכסית הבית לפי המיפוי, מ"ר', 'מרחק מהקו הכחול, מ\'', 'שורה מול התוכנית']
WIDTH = [13, 15, 9, 20, 16, 18, 14, 11, 11, 11, 18, 26, 13, 12, 12]
thin = Side(style='thin', color='B9B6AA'); box = Border(left=thin, right=thin, top=thin, bottom=thin)
fill_in = PatternFill('solid', fgColor='FFF7C2'); known = PatternFill('solid', fgColor='ECEAE3'); head = PatternFill('solid', fgColor='2B2B28')
R = Alignment(horizontal='right', vertical='center', wrap_text=True, readingOrder=2)

ws['A1'] = 'רחובות גובלים לתוכנית 214-3-30 ("מתחם חסידים"), הר אדר: טופס לדיירים'; ws['A1'].font = Font(size=15, bold=True)
ws['A2'] = 'מה ממלאים: רק את התאים הצהובים, ורק בשורה של הבית שלכם. מה שאפור כבר מולא מתוך האפליקציה.'
ws['A3'] = 'איך מוצאים את הבית: בגיליון "מפת הבתים" כל בית מסומן במספר שלו. אם המספר או הרחוב שגויים, כותבים את הכתובת הנכונה בעמודה "תיקון כתובת".'
ws['A4'] = 'כיווני אוויר: הכיוונים שאליהם פונים החלונות והמרפסות, למשל "מערב, דרום". שטחים במטרים רבועים. אין צורך בתעודת זהות. את הקובץ המלא מחזירים למי ששלח אותו.'
for r in (1, 2, 3, 4): ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=len(HEAD)); ws.cell(r, 1).alignment = R
ws.row_dimensions[1].height = 26
H = 6
for i, (t, w) in enumerate(zip(HEAD, WIDTH), 1):
    c = ws.cell(H, i, t); c.font = Font(bold=True, color='FFFFFF'); c.fill = head; c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True, readingOrder=2); c.border = box
    ws.column_dimensions[c.column_letter].width = w
ws.row_dimensions[H].height = 44
out = [[r['id'], r['street'], r['no'], '', '', '', '', '', '', '', '', '', r['foot'], r['edge'], 'ראשונה' if r['first'] else 'שנייה'] for r in rows]
at = next(i for i, r in enumerate(out) if r[1] != 'מבוא הבוסתן')
out.insert(at, ['', 'מבוא הבוסתן', '2', '', '', '', '', '', '', '', '', 'מופיע במפת המועצה, אין לו בית במיפוי של האפליקציה', '', '', ''])
for k, row in enumerate(out, H + 1):
    for i, v in enumerate(row, 1):
        c = ws.cell(k, i, v); c.border = box; c.alignment = R
        c.fill = fill_in if 4 <= i <= 12 else known
        if i == 1: c.font = Font(color='8A877C', size=9); c.number_format = '@'
        if i in (2, 3): c.font = Font(bold=True)
        if i in (3, 7): c.number_format = '@'
    ws.row_dimensions[k].height = 24
ws.freeze_panes = ws.cell(H + 1, 4)
ws.page_setup.orientation = 'landscape'; ws.page_setup.fitToWidth = 1; ws.page_setup.fitToHeight = 0; ws.sheet_properties.pageSetUpPr.fitToPage = True

m = wb.create_sheet('מפת הבתים'); m.sheet_view.rightToLeft = True
m['A1'] = 'מפת הבתים לפי האפליקציה: המספר על כל בית הוא מספר הבית. הקו הכחול הוא גבול התוכנית. הצפון למעלה.'; m['A1'].font = Font(size=13, bold=True)
m['A2'] = 'אדום: מבוא הבוסתן. כחול כהה: נוף הרים. צבע מלא: שורה ראשונה מול התוכנית. סימן שאלה: בית שמספרו לא ידוע. אם משהו שגוי, כתבו את התיקון בטופס.'
img = Image('public/docs/streets-map.png'); img.width = 700; img.height = 700; m.add_image(img, 'A4')
wb.save('public/docs/residents-form.xlsx'); print('rows', len(out))
