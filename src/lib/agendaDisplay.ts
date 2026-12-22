import { businessDate } from "../services/dailyContextRules";

export function isOpenAppointment(status: string) {
  return status === "scheduled" || status === "confirmed";
}

// Calendar cells are local Date objects representing the São Paulo business day.
export function appointmentDay(instant: string) {
  return new Date(businessDate(new Date(instant)) + "T12:00:00");
}

export function appointmentTime(instant: string) {
  return new Date(instant).toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
}
