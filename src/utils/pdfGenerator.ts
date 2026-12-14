import jsPDF from 'jspdf';
import { toPng } from 'html-to-image';

export const downloadInvoicePDF = async (elementId: string, invoiceNo: string): Promise<boolean> => {
  const element = document.getElementById(elementId);
  if (!element) {
    console.warn(`PDF target element #${elementId} not found.`);
    return false;
  }

  try {
    const dataUrl = await toPng(element, {
      quality: 0.95,
      pixelRatio: 2,
      backgroundColor: '#ffffff',
      cacheBust: true,
    });

    if (!dataUrl || dataUrl === 'data:,') {
      console.warn('Empty image returned when generating invoice PDF.');
      return false;
    }

    // A4 dimensions: 210 x 297 mm
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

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
    pdf.save(`${invoiceNo || 'Invoice'}.pdf`);
    return true;
  } catch (error) {
    console.error('Error generating PDF:', error);
    return false;
  }
};
