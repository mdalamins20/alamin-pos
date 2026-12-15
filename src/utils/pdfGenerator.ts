import jsPDF from 'jspdf';
import { toPng } from 'html-to-image';

const renderNodeToPdfPage = async (
  pdf: jsPDF,
  node: HTMLElement,
  isFirstPage: boolean
): Promise<boolean> => {
  const dataUrl = await toPng(node, {
    quality: 0.95,
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    cacheBust: true,
  });

  if (!dataUrl || dataUrl === 'data:,') {
    return false;
  }

  if (!isFirstPage) {
    pdf.addPage('a4', 'portrait');
  }

  const pdfWidth = pdf.internal.pageSize.getWidth();
  const maxPdfHeight = pdf.internal.pageSize.getHeight();

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = (err) => reject(err);
    img.src = dataUrl;
  });

  if (!img.width || !img.height) {
    return false;
  }

  const pdfHeight = (img.height * pdfWidth) / img.width;
  let renderWidth = pdfWidth;
  let renderHeight = pdfHeight;

  if (pdfHeight > maxPdfHeight) {
    const ratio = maxPdfHeight / pdfHeight;
    renderHeight = maxPdfHeight;
    renderWidth = pdfWidth * ratio;
  }

  const xOffset = (pdfWidth - renderWidth) / 2;
  pdf.addImage(dataUrl, 'PNG', xOffset, 0, renderWidth, renderHeight);
  return true;
};

export const downloadInvoicePDF = async (elementId: string, invoiceNo: string): Promise<boolean> => {
  const element = document.getElementById(elementId);
  if (!element) {
    console.warn(`PDF target element #${elementId} not found.`);
    return false;
  }

  try {
    // Standard Bangladeshi A4 dimensions: 210 x 297 mm
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageNodes = Array.from(element.querySelectorAll<HTMLElement>('.invoice-a4-page'));

    if (pageNodes.length > 0) {
      let renderedAny = false;
      for (let i = 0; i < pageNodes.length; i++) {
        const ok = await renderNodeToPdfPage(pdf, pageNodes[i], i === 0);
        if (ok) renderedAny = true;
      }
      if (!renderedAny) return false;
      pdf.save(`${invoiceNo || 'Invoice'}.pdf`);
      return true;
    }

    // Fallback for single-container receipts (e.g., Supplier Purchase Invoice)
    const ok = await renderNodeToPdfPage(pdf, element, true);
    if (!ok) {
      console.warn('Empty image returned when generating invoice PDF.');
      return false;
    }
    pdf.save(`${invoiceNo || 'Invoice'}.pdf`);
    return true;
  } catch (error) {
    console.error('Error generating PDF:', error);
    return false;
  }
};
