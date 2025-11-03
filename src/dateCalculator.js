import { parseISO, format } from "date-fns";


export function countBusinessDays(start, end) {
  try {
    let count = 0;
    let current = new Date(start);
    const endDate = new Date(end);

    if (isNaN(current.getTime()) || isNaN(endDate.getTime())) {
      console.error('Invalid dates:', { start, end });
      return 1;
    }

    current.setHours(0, 0, 0, 0);
    endDate.setHours(0, 0, 0, 0);

    while (current <= endDate) {
      const day = current.getDay();
      if (day !== 0 && day !== 6) {
        count++;
      }
      current.setDate(current.getDate() + 1);
    }
    
    return Math.max(1, count);
  } catch (error) {
    console.error('Error counting business days:', error);
    return 1;
  }
}


export function addBusinessDays(startDate, businessDays) {
  try {
    let current = new Date(startDate);
    let added = 0;

    if (isNaN(current.getTime())) {
      return new Date(startDate);
    }

    current.setHours(0, 0, 0, 0);

    while (added < businessDays) {
      current.setDate(current.getDate() + 1);
      const day = current.getDay();
      if (day !== 0 && day !== 6) {
        added++;
      }
    }
    
    return current;
  } catch (error) {
    console.error('Error adding business days:', error);
    return new Date(startDate);
  }
}


export function calculatePhaseDates(startDate, endDate, phases) {
  if (!startDate || !endDate) {
    console.error('Invalid dates:', { startDate, endDate });
    return [];
  }

  try {
    const start = parseISO(startDate);
    const end = parseISO(endDate);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      console.error('Error parsing dates:', { startDate, endDate });
      return [];
    }

    if (end <= start) {
      console.error('End date must be after start date');
      return [];
    }

    const totalBusinessDays = countBusinessDays(start, end);
    console.log(`Total business days: ${totalBusinessDays} from ${format(start, 'yyyy-MM-dd')} to ${format(end, 'yyyy-MM-dd')}`);

    
    const sorted = [...phases].sort((a, b) => {
      const orderA = a.order ?? 999;
      const orderB = b.order ?? 999;
      return orderA - orderB;
    });

    console.log('SORTED PHASES:');
    sorted.forEach((p, i) => {
      console.log(`${i + 1}. ${p.name} (order: ${p.order}, ${p.percentage}%)`);
    });

    let currentStart = new Date(start);
    const result = [];

    for (let i = 0; i < sorted.length; i++) {
      const phase = sorted[i];
      const percentage = Number(phase.percentage) || 0;

      const daysForPhase = Math.max(
        1,
        Math.round(totalBusinessDays * (percentage / 100))
      );

      let phaseEnd = addBusinessDays(currentStart, daysForPhase - 1);

      if (phaseEnd > end) {
        phaseEnd = new Date(end);
      }

      const finalStart = new Date(currentStart);
      const finalEnd = new Date(phaseEnd);

      result.push({
        ...phase,
        startDate: format(finalStart, "yyyy-MM-dd"),
        dueDate: format(finalEnd, "yyyy-MM-dd"),
        businessDays: daysForPhase
      });

      let nextStart = addBusinessDays(finalEnd, 1);
      if (nextStart > end) {
        nextStart = new Date(end);
      }
      currentStart = nextStart;
    }

    
    console.log('FINAL TIMELINE:');
    result.forEach((p, i) => {
      console.log(`${i + 1}. ${p.name}: ${p.startDate} to ${p.dueDate} (${p.businessDays} days)`);
    });

    return result;
  } catch (error) {
    console.error('Error calculating phase dates:', error);
    return [];
  }
}