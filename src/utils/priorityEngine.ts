
import { Card } from '../types';

// Compares calendar days, ignoring hours and minutes.
// This prevents priorities from changing because of timezone or time-of-day differences.
function getCalendarDaysDifference(targetDate: string | Date, referenceDate: Date = new Date()): number {
    const parseCalendarDate = (value: string | Date): Date => {
        if (value instanceof Date) {
            return new Date(value.getFullYear(), value.getMonth(), value.getDate());
        }

        const datePart = String(value).slice(0, 10);
        const match = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);

        if (match) {
            return new Date(
                Number(match[1]),
                Number(match[2]) - 1,
                Number(match[3])
            );
        }

        const parsed = new Date(value);
        return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
    };

    const target = parseCalendarDate(targetDate);
    const reference = parseCalendarDate(referenceDate);

    const targetDay = Date.UTC(
        target.getFullYear(),
        target.getMonth(),
        target.getDate()
    );

    const referenceDay = Date.UTC(
        reference.getFullYear(),
        reference.getMonth(),
        reference.getDate()
    );

    return Math.round((targetDay - referenceDay) / 86400000);
}

export function calculatePriority(
    card: Card,
    laneTitle: string
): 'Low' | 'Normal' | 'High' | 'Urgent' {

    const column = laneTitle.toLowerCase().replace(/\s/g, '');

    switch (column) {
        case 'welcome': {
            if (!card.pickupDate) return 'Normal';

            const daysUntilPickup = getCalendarDaysDifference(card.pickupDate);

            if (daysUntilPickup >= 15) return 'Normal';
            if (daysUntilPickup >= 13 && daysUntilPickup <= 14) return 'High';
            if (daysUntilPickup >= 11 && daysUntilPickup <= 12) return 'Urgent';

            // If the card remains in Welcome within 10 days of pickup,
            // it is already past the expected workflow window.
            return 'Urgent';
        }

        case 'prep': {
            if (!card.pickupDate) return 'Normal';

            const daysUntilPickup = getCalendarDaysDifference(card.pickupDate);

            if (daysUntilPickup >= 8 && daysUntilPickup <= 10) return 'Normal';
            if (daysUntilPickup >= 6 && daysUntilPickup <= 7) return 'High';
            if (daysUntilPickup >= 4 && daysUntilPickup <= 5) return 'Urgent';

            // Still in Prep after its expected window.
            if (daysUntilPickup <= 3) return 'Urgent';

            return 'Normal';
        }

        case 'premove': {
            if (!card.pickupDate) return 'Normal';

            const daysUntilPickup = getCalendarDaysDifference(card.pickupDate);

            if (daysUntilPickup === 3) return 'Normal';
            if (daysUntilPickup === 2) return 'High';
            if (daysUntilPickup <= 1) return 'Urgent';

            return 'Normal';
        }

        case 'pulive': {
            if (!card.pickupDate) return 'Normal';

            const daysAfterPickup = -getCalendarDaysDifference(card.pickupDate);

            if (daysAfterPickup >= 0 && daysAfterPickup <= 3) return 'Normal';
            if (daysAfterPickup >= 4 && daysAfterPickup <= 5) return 'High';
            if (daysAfterPickup >= 6 && daysAfterPickup <= 7) return 'Urgent';

            return 'Normal';
        }

        default:
            // Keep existing manual priority for columns not covered by these rules.
            return card.priority || 'Normal';
    }
}
