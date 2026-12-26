import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { formatDateBR } from './dateUtils';
import type { Officer, Shift, TimeOff } from '../types/domain';

export interface ReportFilterSummary {
  officerLabel: string;
  monthLabel: string;
  yearLabel: string;
  modalityLabel: string;
}

export interface OfficerReportRow {
  officerName: string;
  badgeId: string;
  roleTitle: string;
  status: string;
  shifts12h: number;
  shifts24h: number;
  creditsEarnedPeriod: number;
  creditsUsedPeriod: number;
  currentBalanceTotal: number;
}

export function exportReportPDF(
  officerRows: OfficerReportRow[],
  shifts: Shift[],
  timeOffs: TimeOff[],
  filters: ReportFilterSummary
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text('Relatório de Controle de Plantões e Folgas Compensatórias', 14, 16);

  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Filtros: Policial: ${filters.officerLabel}  |  Mês: ${filters.monthLabel}  |  Ano: ${filters.yearLabel}  |  Modalidade: ${filters.modalityLabel}`,
    14,
    23
  );
  doc.text(`Emitido em: ${new Date().toLocaleString('pt-BR')}`, 14, 28);

  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Quadro Consolidado por Oficial Investigador', 14, 36);

  autoTable(doc, {
    startY: 39,
    head: [
      [
        'Oficial Investigador',
        'Matrícula',
        'Cargo / Função',
        'Situação',
        'Plantões 12h',
        'Plantões 24h',
        'Folgas Adquiridas',
        'Folgas Utilizadas',
        'Saldo Atual',
      ],
    ],
    body: officerRows.map((r) => [
      r.officerName,
      r.badgeId || '—',
      r.roleTitle || '—',
      r.status,
      String(r.shifts12h),
      String(r.shifts24h),
      `${r.creditsEarnedPeriod} d`,
      `${r.creditsUsedPeriod} d`,
      `${r.currentBalanceTotal} d`,
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 90;

  if (shifts.length > 0) {
    doc.setFontSize(11);
    doc.text('2. Detalhamento de Plantões Realizados', 14, afterSummaryY + 10);
    autoTable(doc, {
      startY: afterSummaryY + 13,
      head: [['Data', 'Policial', 'Modalidade', 'Horário', 'Crédito', 'Responsável', 'Observações']],
      body: shifts.map((s) => [
        formatDateBR(s.date),
        s.officerName,
        s.modality === '12h' ? 'Noturno 12h' : 'Plantão 24h',
        `${s.startTime} às ${s.endTime}`,
        `+${s.credits} d`,
        s.recordedByName,
        s.notes || '—',
      ]),
      styles: { fontSize: 8, cellPadding: 2.2 },
      headStyles: { fillColor: [30, 58, 138], textColor: 255 },
    });
  }

  const afterShiftsY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? afterSummaryY + 20;

  if (timeOffs.length > 0) {
    doc.setFontSize(11);
    doc.text('3. Detalhamento de Folgas Utilizadas / Programadas', 14, afterShiftsY + 10);
    autoTable(doc, {
      startY: afterShiftsY + 13,
      head: [['Início', 'Policial', 'Dias', 'Datas Cobertas', 'Origem dos Créditos', 'Motivo']],
      body: timeOffs.map((t) => [
        formatDateBR(t.startDate),
        t.officerName,
        `${t.daysCount} d`,
        t.dates.map(formatDateBR).join(', '),
        t.originSummary || '—',
        t.reason || '—',
      ]),
      styles: { fontSize: 8, cellPadding: 2.2 },
      headStyles: { fillColor: [4, 120, 87], textColor: 255 },
    });
  }

  const dateTag = new Date().toISOString().slice(0, 10);
  doc.save(`relatorio-plantoes-folgas-${dateTag}.pdf`);
}

export function exportReportExcel(
  officerRows: OfficerReportRow[],
  shifts: Shift[],
  timeOffs: TimeOff[],
  allOfficers: Officer[]
): void {
  const wb = XLSX.utils.book_new();

  const summarySheet = XLSX.utils.json_to_sheet(
    officerRows.map((r) => ({
      'Oficial Investigador': r.officerName,
      Matrícula: r.badgeId || '',
      Cargo: r.roleTitle || '',
      Situação: r.status,
      'Plantões 12h': r.shifts12h,
      'Plantões 24h': r.shifts24h,
      'Folgas Adquiridas (Período)': r.creditsEarnedPeriod,
      'Folgas Utilizadas (Período)': r.creditsUsedPeriod,
      'Saldo Atual Total (Dias)': r.currentBalanceTotal,
    }))
  );
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Resumo Equipe');

  const shiftsSheet = XLSX.utils.json_to_sheet(
    shifts.map((s) => ({
      Data: formatDateBR(s.date),
      Policial: s.officerName,
      Matrícula: s.officerBadge || '',
      Modalidade: s.modality === '12h' ? 'Plantão Noturno 12h' : 'Plantão 24h',
      Início: s.startTime,
      Término: s.endTime,
      'Créditos (Dias)': s.credits,
      Responsável: s.recordedByName,
      Observações: s.notes || '',
    }))
  );
  XLSX.utils.book_append_sheet(wb, shiftsSheet, 'Plantões');

  const timeOffsSheet = XLSX.utils.json_to_sheet(
    timeOffs.map((t) => ({
      'Data Inicial': formatDateBR(t.startDate),
      Policial: t.officerName,
      'Dias Utilizados': t.daysCount,
      'Datas da Folga': t.dates.map(formatDateBR).join(', '),
      'Origem dos Créditos': t.originSummary || '',
      'Autorização Saldo Negativo': t.adminOverrideNegative ? 'Sim' : 'Não',
      Responsável: t.recordedByName,
      Motivo: t.reason || '',
    }))
  );
  XLSX.utils.book_append_sheet(wb, timeOffsSheet, 'Folgas Utilizadas');

  const ledgerSheet = XLSX.utils.json_to_sheet(
    allOfficers.map((o) => ({
      'Oficial Investigador': o.fullName,
      Matrícula: o.badgeId || '',
      'Total Adquirido': o.creditsEarned,
      'Total Utilizado': o.creditsUsed,
      'Saldo Disponível': o.balance,
    }))
  );
  XLSX.utils.book_append_sheet(wb, ledgerSheet, 'Saldos Gerais');

  const dateTag = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `relatorio-plantoes-folgas-${dateTag}.xlsx`);
}
