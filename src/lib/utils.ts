import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function getImageUrl(imagePath?: string): string {
  if (!imagePath) return '';
  return imagePath;
}

/**
 * Formats any ISO string / Date / Firestore Timestamp to Bangladesh-friendly DD/MM/YYYY.
 */
export function formatDateBD(input?: any): string {
  if (!input) return 'N/A';
  const d =
    typeof input?.toDate === 'function'
      ? input.toDate()
      : input instanceof Date
      ? input
      : new Date(input);
  if (isNaN(d.getTime())) return 'N/A';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTimeBD(input?: any): string {
  if (!input) return 'N/A';
  const d =
    typeof input?.toDate === 'function'
      ? input.toDate()
      : input instanceof Date
      ? input
      : new Date(input);
  if (isNaN(d.getTime())) return 'N/A';
  const datePart = d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart}, ${timePart}`;
}

/**
 * Consistent client-side multi-shop filter used across Dashboard, Reports, Inventory,
 * Invoices, Dues, Expenses, and Purchases (0 extra Firestore reads).
 */
export function matchesSelectedShops(
  itemShopId: string | number | null | undefined,
  selectedShops: string[],
  totalShopsCount = 0
): boolean {
  if (!selectedShops || selectedShops.length === 0) return true;
  if (totalShopsCount > 0 && selectedShops.length >= totalShopsCount) return true;
  // Items without a specific showroom (All / Default Showroom) always remain visible
  if (!itemShopId) return true;
  return selectedShops.includes(String(itemShopId));
}

export function exportToCSV(data: any[], filename: string) {
  if (!data || !data.length) return;
  // Collect union of headers across all rows so optional columns are never lost
  const headerSet = new Set<string>();
  for (const row of data) {
    if (row && typeof row === 'object') {
      Object.keys(row).forEach((k) => headerSet.add(k));
    }
  }
  const headers = Array.from(headerSet);

  const sanitizeCell = (val: any): string => {
    if (val === null || val === undefined) return '""';
    let str = String(val);
    // Neutralize CSV formula injection (=, +, -, @, tab, CR)
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    return `"${str.replace(/"/g, '""')}"`;
  };

  const csvRows = [headers.map(sanitizeCell).join(',')];
  for (const row of data) {
    const values = headers.map((header) => sanitizeCell(row?.[header]));
    csvRows.push(values.join(','));
  }

  // Prefix UTF-8 BOM (\uFEFF) so Excel opens Bengali/Unicode text cleanly
  const csvString = '\uFEFF' + csvRows.join('\r\n');
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('hidden', '');
  a.setAttribute('href', url);
  a.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
}

/**
 * Converts a File (image) to a Base64 data URL.
 * Resizes large images to max width/height of 800px to ensure it stays well
 * under Firestore's 1MB document limit while maintaining sharp quality.
 */
export function fileToBase64(file: File, maxWidth = 800, maxHeight = 800, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      return reject(new Error('Window is not defined'));
    }

    const reader = new FileReader();
    reader.onerror = (err) => reject(err);

    // If not an image, read raw base64 data url
    if (!file.type.startsWith('image/')) {
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
      return;
    }

    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => {
        // Fallback to raw data url if image element fails
        resolve(event.target?.result as string);
      };
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxHeight) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          resolve(event.target?.result as string);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const mimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        let dataUrl = canvas.toDataURL(mimeType, quality);
        // Ensure compressed Base64 always stays safely under Firestore's 750KB rule limit
        if (dataUrl.length > 650000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        }
        if (dataUrl.length > 650000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.55);
        }
        resolve(dataUrl);
      };

      img.src = event.target?.result as string;
    };

    reader.readAsDataURL(file);
  });
}

