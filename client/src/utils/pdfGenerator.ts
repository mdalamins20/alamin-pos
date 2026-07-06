import jsPDF from 'jspdf';
import { toPng } from 'html-to-image';

export const downloadInvoicePDF = async (elementId: string, invoiceNo: string) => {
  const element = document.getElementById(elementId);
  if (!element) return;

  try {
    // Temporarily ensure it's visible for capture if it's hidden
    const originalDisplay = element.style.display;
    element.style.display = 'block';

    const dataUrl = await toPng(element, {
      quality: 0.95,
      pixelRatio: 2 // higher scale for better resolution
    });
    
    element.style.display = originalDisplay;

    // A4 dimensions: 210 x 297 mm
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    const pdfWidth = pdf.internal.pageSize.getWidth();
    
    // Create an image object to get the natural dimensions
    const img = new Image();
    img.src = dataUrl;
    await new Promise((resolve) => {
      img.onload = resolve;
    });

    const canvasWidth = img.width;
    const canvasHeight = img.height;

    const pdfHeight = (canvasHeight * pdfWidth) / canvasWidth;
    
    const maxPdfHeight = pdf.internal.pageSize.getHeight();
    
    let renderWidth = pdfWidth;
    let renderHeight = pdfHeight;
    
    if (pdfHeight > maxPdfHeight) {
       // Scale down to fit one page
       const ratio = maxPdfHeight / pdfHeight;
       renderHeight = maxPdfHeight;
       renderWidth = pdfWidth * ratio;
    }

    // Center it if scaled down
    const xOffset = (pdfWidth - renderWidth) / 2;

    pdf.addImage(dataUrl, 'PNG', xOffset, 0, renderWidth, renderHeight);
    pdf.save(`${invoiceNo}.pdf`);
  } catch (error) {
    console.error('Error generating PDF', error);
  }
};
