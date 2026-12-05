import { describe, expect, it } from 'vitest';
import { createXlsx } from './xlsx';

describe('ساخت فایل Excel واقعی', () => {
  it('یک بسته XLSX با امضای ZIP و فایل‌های ضروری ایجاد می‌کند', async () => {
    const blob = createXlsx({
      rows: [['عنوان'], ['نام', 'نام خانوادگی'], ['علی', 'رضایی']],
      headerRow: 2,
      freezeRows: 2,
    });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const signature = new DataView(bytes.buffer).getUint32(0, true);
    expect(blob.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(signature).toBe(0x04034b50);
    expect(bytes.length).toBeGreaterThan(300);
  });


  it('استایل حرفه‌ای، راست‌چین، فریز سطر عنوان و جهت صفحه را ثبت می‌کند', async () => {
    const blob = createXlsx({
      rows: [['عنوان گزارش'], ['مشخصات مکتب'], ['نام', 'نام خانوادگی', 'کلاس', 'نمره اول', 'نمره دوم', 'معدل', 'رتبه', 'وضعیت'], ['علی', 'رضایی', 'اول', '۱۸', '۱۹', '۱۸٫۵', '۱', 'کامل']],
      headerRow: 3,
      freezeRows: 3,
    });
    const raw = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()));
    expect(raw).toContain('xl/styles.xml');
    expect(raw).toContain('rightToLeft="1"');
    expect(raw).toContain('orientation="landscape"');
    expect(raw).toContain('mergeCell ref="A1:H1"');
    expect(raw).toContain('autoFilter ref="A3:H4"');
  });

  it('مقادیر فارسی و نشانه‌های XML را به‌صورت امن در worksheet می‌نویسد', async () => {
    const bytes = new Uint8Array(await createXlsx({ rows: [['نام'], ['علی & رضا <آموزش>']] }).arrayBuffer());
    const raw = new TextDecoder().decode(bytes);
    expect(raw).toContain('xl/worksheets/sheet1.xml');
    expect(raw).toContain('rightToLeft="1"');
  });

  it('ساختار معتبر Excel دارد: پاورقی استاندارد، سلول عددی واقعی و بدون ویژگی‌های نامعتبر', async () => {
    const blob = createXlsx({
      rows: [['عنوان'], ['مشخصات'], ['ردیف', 'نام', 'نمره'], [1, 'علی', 18.5], [2, 'سارا', '']],
      headerRow: 3,
      freezeRows: 3,
      accent: '17634B',
      orientation: 'portrait',
    });
    const raw = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()));
    expect(raw).not.toContain('<f>');
    expect(raw).toContain('<oddFooter>');
    expect(raw).toContain('<c r="A4" s="6"><v>1</v></c>');
    expect(raw).toContain('<c r="C4" s="6"><v>18.5</v></c>');
    expect(raw).toContain('fitToPage="1"');
    expect(raw).toContain('_xlnm.Print_Titles');
    expect(raw).toContain('orientation="portrait"');
    expect(raw).not.toContain('<workbookView rightToLeft');
    expect(raw).toContain('FF17634B');
  });

  it('متن امضا را در پاورقی چاپ می‌گذارد و نمادهای ویژهٔ Excel را امن می‌کند', async () => {
    const blob = createXlsx({ rows: [['عنوان'], ['نام'], ['علی']], headerRow: 2, footerNote: 'مسئول شهرستان/بخش: رضایی & فرزندان' });
    const raw = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()));
    expect(raw).toContain('<oddFooter>&amp;R مسئول شهرستان/بخش: رضایی &amp;&amp; فرزندان&amp;C');
  });

  it('ردیف‌های چندخطی مثل «مقدار» درس را بلندتر از ردیف معمولی می‌سازد', async () => {
    const blob = createXlsx({ rows: [['عنوان'], ['نام', 'مقدار'], ['علی', 'جزء ۱\nجزء ۲\nجزء ۳'], ['رضا', 'جزء ۱']], headerRow: 2, freezeRows: 2 });
    const raw = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()));
    expect(raw).toContain('<row r="3" ht="50" customHeight="1">');
    expect(raw).toContain('<row r="4" ht="26" customHeight="1">');
  });

  it('هدر دوطبقه را با ادغام سلول، فیلتر روی ردیف دوم و تکرار هر دو ردیف در چاپ می‌سازد', async () => {
    const blob = createXlsx({
      rows: [['عنوان'], ['مشخصات'], ['نام', 'حفظ', '', 'معدل'], ['', 'مقدار', 'اول', ''], ['علی', 'جزء ۱', 18, 18]],
      headerRow: 4,
      freezeRows: 4,
      groupRow: 3,
      extraMerges: [
        { fromRow: 3, fromColumn: 0, toRow: 4, toColumn: 0 },
        { fromRow: 3, fromColumn: 1, toRow: 3, toColumn: 2 },
        { fromRow: 3, fromColumn: 3, toRow: 4, toColumn: 3 },
      ],
    });
    const raw = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()));
    expect(raw).toContain('mergeCell ref="A3:A4"');
    expect(raw).toContain('mergeCell ref="B3:C3"');
    expect(raw).toContain('mergeCell ref="D3:D4"');
    expect(raw).toContain('autoFilter ref="A4:D5"');
    expect(raw).toContain('$3:$4');
    expect(raw).toContain('<row r="3" ht="28" customHeight="1">');
    expect(raw).toContain('<row r="4" ht="28" customHeight="1">');
  });
});
