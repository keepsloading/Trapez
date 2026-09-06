export interface ExportItem {
  id: string;
  date: string;
  time: string;
  title: string;
  category: string;
  kind: 'spent' | 'earned';
  amount: number; // decimal major unit
  currency?: string;
  currencySymbol?: string;
  tags?: string[];
}

export interface ExportSummary {
  spent: number;
  earned: number;
  net: number;
  filterLabel: string;
}

const escapeCsv = (value: string | number): string => {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const escapeXml = (value: string | number): string => {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
};

/**
 * Generates a clean, beautifully formatted CSV file with UTF-8 BOM,
 * an executive summary block, and properly escaped tabular data.
 */
export function generateCsv(entries: ExportItem[], summary: ExportSummary, currencySymbol = '₹'): string {
  const todayStr = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date());

  const lines: string[] = [
    '\uFEFF"SORTS-ME SPENDING & INCOME REPORT"',
    `"Generated on","${todayStr}"`,
    `"Scope / Filter","${summary.filterLabel}"`,
    `"Transaction Count","${entries.length}"`,
    '',
    '"FINANCIAL SUMMARY"',
    `"Total Expenses","-${currencySymbol}${summary.spent.toFixed(2)}"`,
    `"Total Income","+${currencySymbol}${summary.earned.toFixed(2)}"`,
    `"Net Cash Flow","${summary.net >= 0 ? '+' : '-'}${currencySymbol}${Math.abs(summary.net).toFixed(2)}"`,
    '',
    '"TRANSACTION DETAILS"',
    [
      'Date',
      'Time',
      'Description',
      'Category',
      'Type',
      `Amount (${currencySymbol})`,
      'Status / Tags',
    ]
      .map(escapeCsv)
      .join(','),
  ];

  entries.forEach((entry) => {
    const isSpent = entry.kind === 'spent';
    const sym = entry.currencySymbol || currencySymbol;
    const amountStr = `${isSpent ? '-' : '+'}${sym}${entry.amount.toFixed(2)}`;
    const tagsStr = entry.tags?.join(', ') || '—';

    lines.push(
      [
        entry.date,
        entry.time,
        entry.title,
        entry.category,
        isSpent ? 'Expense' : 'Income',
        amountStr,
        tagsStr,
      ]
        .map(escapeCsv)
        .join(','),
    );
  });

  lines.push('');
  lines.push(
    [
      'TOTALS',
      '',
      '',
      '',
      '',
      `-${currencySymbol}${summary.spent.toFixed(2)} / +${currencySymbol}${summary.earned.toFixed(2)}`,
      `Net: ${summary.net >= 0 ? '+' : '-'}${currencySymbol}${Math.abs(summary.net).toFixed(2)}`,
    ]
      .map(escapeCsv)
      .join(','),
  );

  return lines.join('\r\n');
}

/**
 * Generates a styled Excel XML Spreadsheet (.xls) containing
 * custom colors (#00011B), bold KPI cards, and currency formats.
 */
export function generateExcelXml(entries: ExportItem[], summary: ExportSummary, currencySymbol = '₹'): string {
  const todayStr = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date());

  const rowsXml = entries
    .map((entry) => {
      const isSpent = entry.kind === 'spent';
      const amount = isSpent ? -entry.amount : entry.amount;
      const amountStyle = isSpent ? 'SpentAmount' : 'EarnedAmount';
      const tags = escapeXml(entry.tags?.join(', ') || '—');

      return `   <Row ss:Height="21">
    <Cell ss:StyleID="RowDate"><Data ss:Type="String">${escapeXml(entry.date)}</Data></Cell>
    <Cell ss:StyleID="RowTime"><Data ss:Type="String">${escapeXml(entry.time)}</Data></Cell>
    <Cell ss:StyleID="RowText"><Data ss:Type="String">${escapeXml(entry.title)}</Data></Cell>
    <Cell ss:StyleID="RowPill"><Data ss:Type="String">${escapeXml(entry.category)}</Data></Cell>
    <Cell ss:StyleID="RowPill"><Data ss:Type="String">${isSpent ? 'Expense' : 'Income'}</Data></Cell>
    <Cell ss:StyleID="${amountStyle}"><Data ss:Type="Number">${amount}</Data></Cell>
    <Cell ss:StyleID="RowText"><Data ss:Type="String">${tags}</Data></Cell>
   </Row>`;
    })
    .join('\n');

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <DocumentProperties xmlns="urn:schemas-microsoft-com:office:office">
  <Title>Sorts-Me Spending &amp; Income Report</Title>
  <Author>Sorts-Me</Author>
  <Created>${new Date().toISOString()}</Created>
 </DocumentProperties>
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center"/>
   <Font ss:FontName="Segoe UI" ss:Size="10" ss:Color="#111827"/>
  </Style>
  <Style ss:ID="ReportTitle">
   <Font ss:FontName="Segoe UI" ss:Size="16" ss:Bold="1" ss:Color="#00011B"/>
   <Alignment ss:Vertical="Center"/>
  </Style>
  <Style ss:ID="MetaLabel">
   <Font ss:FontName="Segoe UI" ss:Size="9" ss:Bold="1" ss:Color="#6B7280"/>
  </Style>
  <Style ss:ID="MetaValue">
   <Font ss:FontName="Segoe UI" ss:Size="9" ss:Color="#374151"/>
  </Style>
  <Style ss:ID="KpiCardHeader">
   <Font ss:FontName="Segoe UI" ss:Size="9" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#00011B" ss:Pattern="Solid"/>
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
  </Style>
  <Style ss:ID="KpiSpent">
   <Font ss:FontName="Segoe UI" ss:Size="12" ss:Bold="1" ss:Color="#DC2626"/>
   <Interior ss:Color="#FEF2F2" ss:Pattern="Solid"/>
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <NumberFormat ss:Format="-$#,##0.00"/>
  </Style>
  <Style ss:ID="KpiEarned">
   <Font ss:FontName="Segoe UI" ss:Size="12" ss:Bold="1" ss:Color="#16A34A"/>
   <Interior ss:Color="#F0FDF4" ss:Pattern="Solid"/>
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <NumberFormat ss:Format="+$#,##0.00"/>
  </Style>
  <Style ss:ID="KpiNet">
   <Font ss:FontName="Segoe UI" ss:Size="12" ss:Bold="1" ss:Color="#00011B"/>
   <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <NumberFormat ss:Format="$#,##0.00"/>
  </Style>
  <Style ss:ID="TableHead">
   <Font ss:FontName="Segoe UI" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#00011B" ss:Pattern="Solid"/>
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#00011B"/>
   </Borders>
  </Style>
  <Style ss:ID="RowDate">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E7EB"/>
   </Borders>
  </Style>
  <Style ss:ID="RowTime">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Segoe UI" ss:Size="9" ss:Color="#6B7280"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E7EB"/>
   </Borders>
  </Style>
  <Style ss:ID="RowText">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E7EB"/>
   </Borders>
  </Style>
  <Style ss:ID="RowPill">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Segoe UI" ss:Size="9" ss:Color="#4B5563"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E7EB"/>
   </Borders>
  </Style>
  <Style ss:ID="SpentAmount">
   <Font ss:FontName="Segoe UI" ss:Size="10" ss:Bold="1" ss:Color="#DC2626"/>
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <NumberFormat ss:Format="-$#,##0.00"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E7EB"/>
   </Borders>
  </Style>
  <Style ss:ID="EarnedAmount">
   <Font ss:FontName="Segoe UI" ss:Size="10" ss:Bold="1" ss:Color="#16A34A"/>
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <NumberFormat ss:Format="+$#,##0.00"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E7EB"/>
   </Borders>
  </Style>
  <Style ss:ID="TotalLabel">
   <Font ss:FontName="Segoe UI" ss:Size="10" ss:Bold="1" ss:Color="#00011B"/>
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#00011B"/>
    <Border ss:Position="Bottom" ss:LineStyle="Double" ss:Weight="3" ss:Color="#00011B"/>
   </Borders>
  </Style>
  <Style ss:ID="TotalValue">
   <Font ss:FontName="Segoe UI" ss:Size="10" ss:Bold="1" ss:Color="#00011B"/>
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <NumberFormat ss:Format="$#,##0.00"/>
   <Borders>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#00011B"/>
    <Border ss:Position="Bottom" ss:LineStyle="Double" ss:Weight="3" ss:Color="#00011B"/>
   </Borders>
  </Style>
 </Styles>
 <Worksheet ss:Name="Sorts-Me Report">
  <Table>
   <Column ss:Width="90"/>
   <Column ss:Width="75"/>
   <Column ss:Width="190"/>
   <Column ss:Width="100"/>
   <Column ss:Width="85"/>
   <Column ss:Width="110"/>
   <Column ss:Width="140"/>

   <!-- Report Title -->
   <Row ss:Height="30">
    <Cell ss:MergeAcross="6" ss:StyleID="ReportTitle"><Data ss:Type="String">SORTS-ME FINANCIAL REPORT</Data></Cell>
   </Row>
   <Row ss:Height="18">
    <Cell ss:StyleID="MetaLabel"><Data ss:Type="String">Generated:</Data></Cell>
    <Cell ss:MergeAcross="2" ss:StyleID="MetaValue"><Data ss:Type="String">${escapeXml(todayStr)}</Data></Cell>
    <Cell ss:StyleID="MetaLabel"><Data ss:Type="String">Filter Scope:</Data></Cell>
    <Cell ss:MergeAcross="1" ss:StyleID="MetaValue"><Data ss:Type="String">${escapeXml(summary.filterLabel)}</Data></Cell>
   </Row>
   <Row ss:Height="12"/>

   <!-- Summary KPI Cards -->
   <Row ss:Height="18">
    <Cell ss:MergeAcross="1" ss:StyleID="KpiCardHeader"><Data ss:Type="String">TOTAL EXPENSES</Data></Cell>
    <Cell ss:StyleID="Default"/>
    <Cell ss:MergeAcross="1" ss:StyleID="KpiCardHeader"><Data ss:Type="String">TOTAL INCOME</Data></Cell>
    <Cell ss:StyleID="Default"/>
    <Cell ss:StyleID="KpiCardHeader"><Data ss:Type="String">NET CASH FLOW</Data></Cell>
   </Row>
   <Row ss:Height="26">
    <Cell ss:MergeAcross="1" ss:StyleID="KpiSpent"><Data ss:Type="Number">${-summary.spent}</Data></Cell>
    <Cell ss:StyleID="Default"/>
    <Cell ss:MergeAcross="1" ss:StyleID="KpiEarned"><Data ss:Type="Number">${summary.earned}</Data></Cell>
    <Cell ss:StyleID="Default"/>
    <Cell ss:StyleID="KpiNet"><Data ss:Type="Number">${summary.net}</Data></Cell>
   </Row>
   <Row ss:Height="16"/>

   <!-- Data Table Header -->
   <Row ss:Height="24">
    <Cell ss:StyleID="TableHead"><Data ss:Type="String">Date</Data></Cell>
    <Cell ss:StyleID="TableHead"><Data ss:Type="String">Time</Data></Cell>
    <Cell ss:StyleID="TableHead"><Data ss:Type="String">Description</Data></Cell>
    <Cell ss:StyleID="TableHead"><Data ss:Type="String">Category</Data></Cell>
    <Cell ss:StyleID="TableHead"><Data ss:Type="String">Type</Data></Cell>
    <Cell ss:StyleID="TableHead"><Data ss:Type="String">Amount</Data></Cell>
    <Cell ss:StyleID="TableHead"><Data ss:Type="String">Tags</Data></Cell>
   </Row>

   <!-- Transactions -->
${rowsXml}

   <!-- Footer Totals -->
   <Row ss:Height="24">
    <Cell ss:MergeAcross="4" ss:StyleID="TotalLabel"><Data ss:Type="String">NET BALANCE (${entries.length} items):</Data></Cell>
    <Cell ss:StyleID="TotalValue"><Data ss:Type="Number">${summary.net}</Data></Cell>
    <Cell ss:StyleID="TotalLabel"/>
   </Row>
  </Table>
 </Worksheet>
</Workbook>`;
}

export function downloadFile(content: string, filename: string, mimeType: string) {
  // 1. Android Native Bridge: Trigger native Share & Copy sheet
  if (typeof window !== 'undefined' && window.AndroidSortsMe?.shareExport) {
    try {
      window.AndroidSortsMe.shareExport(content, filename, mimeType);
      return;
    } catch (e) {
      console.error('Failed to trigger native shareExport:', e);
    }
  }

  // 2. Web Share API (mobile browsers / supported desktop)
  if (typeof navigator !== 'undefined' && navigator.canShare) {
    try {
      const file = new File([content], filename, { type: mimeType });
      if (navigator.canShare({ files: [file] })) {
        navigator
          .share({
            files: [file],
            title: filename,
          })
          .catch((err) => {
            // If user dismissed share sheet, don't fall back to unwanted download
            if (err.name !== 'AbortError') {
              triggerBrowserDownload(content, filename, mimeType);
            }
          });
        return;
      }
    } catch {
      // Fall through to standard browser download
    }
  }

  // 3. Fallback: Browser download
  triggerBrowserDownload(content, filename, mimeType);
}

function triggerBrowserDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
