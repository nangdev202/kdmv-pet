import Foundation
import EventKit

let store = EKEventStore()
func allowed() -> Bool {
    let status = EKEventStore.authorizationStatus(for: .event)
    if #available(macOS 14.0, *) { return status == .fullAccess || status == .authorized }
    return status == .authorized
}
if CommandLine.arguments.contains("--check") {
    print(allowed() ? "authorized" : "not-authorized")
    exit(0)
}
if !allowed() && CommandLine.arguments.contains("--request") {
    var done = false
    if #available(macOS 14.0, *) {
        store.requestFullAccessToEvents { _, _ in DispatchQueue.main.async { done = true } }
    } else {
        store.requestAccess(to: .event) { _, _ in DispatchQueue.main.async { done = true } }
    }
    let deadline = Date().addingTimeInterval(60)
    while !done && Date() < deadline { RunLoop.current.run(until: Date().addingTimeInterval(0.05)) }
}
guard allowed() else { FileHandle.standardError.write(Data("Calendar permission is not granted".utf8)); exit(2) }
let start = Calendar.current.startOfDay(for: Date())
let end = Calendar.current.date(byAdding: .day, value: 31, to: start)!
let events = store.events(matching: store.predicateForEvents(withStart: start, end: end, calendars: nil))
let result: [[String: Any]] = events.sorted { $0.startDate < $1.startDate }.prefix(300).map { e in
    ["id": e.eventIdentifier ?? UUID().uuidString,
     "title": String((e.title ?? "Event").prefix(160)),
     "start": Int(e.startDate.timeIntervalSince1970 * 1000),
     "end": Int(e.endDate.timeIntervalSince1970 * 1000), "allDay": e.isAllDay]
}
let json = try JSONSerialization.data(withJSONObject: result)
FileHandle.standardOutput.write(json)
