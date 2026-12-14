import XCTest

final class BookOurSpaceUITests: XCTestCase {
    private let demoPassword = "bookourspace"
    override func setUpWithError() throws { continueAfterFailure = false }
    private func wait(_ s: TimeInterval) { Thread.sleep(forTimeInterval: s) }
    private func button(_ app: XCUIApplication, _ label: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label == %@", label)).firstMatch
    }

    /// Signed-out state exposes "Continue with Google" (welcome overlay or guest header).
    private func isSignedOut(_ app: XCUIApplication) -> Bool {
        let google = button(app, "Continue with Google")
        return google.exists && google.isHittable
    }

    private func ensureSignedOut(_ app: XCUIApplication) {
        for _ in 0..<3 {
            if isSignedOut(app) { return }
            let profile = button(app, "Profile")
            if profile.waitForExistence(timeout: 2) && profile.isHittable {
                profile.tap(); wait(1.2)
                let signOut = app.buttons.matching(NSPredicate(format: "label == 'Sign Out'")).firstMatch
                if signOut.waitForExistence(timeout: 2) {
                    signOut.tap(); wait(1)
                    confirmSignOut(app)
                    wait(4)
                }
            } else {
                app.terminate(); app.launch(); wait(5)
            }
        }
    }

    /// Reset to a clean first-run entry screen if the app remained in guest mode.
    private func resetToEntryIfNeeded(_ app: XCUIApplication) {
        if isSignedOut(app) { return }
        // A guest-only state has no sign-in entry; relaunching is not enough, so
        // tests that need login are skipped with an explicit diagnostic rather
        // than silently failing later.
        XCTFail("App is not at a sign-in entry; buttons: \(app.buttons.allElementsBoundByIndex.prefix(8).map { $0.label })")
    }

    private func confirmSignOut(_ app: XCUIApplication) {
        let confirms = app.buttons.matching(NSPredicate(format: "label == 'Sign Out'"))
        guard confirms.count > 0 else { return }
        let cancel = app.buttons.matching(NSPredicate(format: "label == 'Cancel'")).firstMatch
        var index = confirms.count - 1
        if cancel.exists {
            for i in 0..<confirms.count where abs(confirms.element(boundBy: i).frame.midY - cancel.frame.midY) < 30 {
                index = i
            }
        }
        confirms.element(boundBy: index).tap()
    }

    private func login(_ app: XCUIApplication, username: String) {
        let google = button(app, "Continue with Google")
        XCTAssertTrue(google.waitForExistence(timeout: 10), "Signed-out entry point must be visible")
        google.tap()
        let userField = app.textFields.firstMatch
        XCTAssertTrue(userField.waitForExistence(timeout: 6), "Local sign-in modal should show username field")
        userField.tap(); userField.typeText(username)
        let passField = app.secureTextFields.firstMatch
        XCTAssertTrue(passField.waitForExistence(timeout: 4), "Local sign-in modal should show password field")
        passField.tap(); passField.typeText(demoPassword)
        let signIn = app.buttons.matching(NSPredicate(format: "label == 'Sign in'")).firstMatch
        XCTAssertTrue(signIn.waitForExistence(timeout: 4))
        signIn.tap(); wait(6)
    }

    private func signedIn(_ app: XCUIApplication, timeout: TimeInterval = 10) {
        XCTAssertTrue(button(app, "Profile").waitForExistence(timeout: timeout), "Profile tab should be visible after sign-in")
    }

    /// Signs out through the real Profile UI and asserts the entry screen returns.
    private func logoutToEntry(_ app: XCUIApplication) {
        button(app, "Profile").tap(); wait(1.5)
        let signOut = app.buttons.matching(NSPredicate(format: "label == 'Sign Out'")).firstMatch
        XCTAssertTrue(signOut.waitForExistence(timeout: 5))
        signOut.tap(); wait(1)
        XCTAssertGreaterThan(app.buttons.matching(NSPredicate(format: "label == 'Sign Out'")).count, 1, "Sign-out confirmation action must be present")
        confirmSignOut(app)
        wait(8)
        if !isSignedOut(app) {
            print("POST_LOGOUT_BUTTONS: \(app.buttons.allElementsBoundByIndex.prefix(15).map { $0.label })")
            print("POST_LOGOUT_TEXTS: \(app.staticTexts.allElementsBoundByIndex.prefix(10).map { $0.label })")
        }
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label == 'Continue with Google'")).firstMatch.waitForExistence(timeout: 10), "Logout must return to a visible sign-in entry; guest-only state hides login")
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label == 'Explore Spaces as Guest'")).firstMatch.waitForExistence(timeout: 10))
    }

    func test01CustomerLoginSessionRestoreAndLogout() throws {
        let app = XCUIApplication(); app.launch(); wait(6)
        ensureSignedOut(app)
        login(app, username: "customer")
        signedIn(app)
        app.terminate(); app.launch(); wait(6)
        signedIn(app, timeout: 12)
        logoutToEntry(app)
    }

    func test02OwnerDashboardNavigation() throws {
        let app = XCUIApplication(); app.launch(); wait(6)
        ensureSignedOut(app)
        login(app, username: "provider")
        signedIn(app)
        let hub = app.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] 'Provider & Seller Hub'")).firstMatch
        if !hub.waitForExistence(timeout: 12) {
            print("PROVIDER_DEBUG_TEXTS: \(app.staticTexts.allElementsBoundByIndex.map { $0.label }.filter { $0.lowercased().contains("provider") || $0.lowercased().contains("hub") || $0.lowercased().contains("admin") }.prefix(12))")
            print("PROVIDER_DEBUG_BUTTONS: \(app.buttons.allElementsBoundByIndex.map { $0.label }.filter { $0.lowercased().contains("provider") || $0.lowercased().contains("hub") || $0.lowercased().contains("home") }.prefix(12))")
        }
        XCTAssertTrue(hub.exists, "Provider dashboard should render after provider sign-in")
        logoutToEntry(app)
    }

    func test03AdminConsoleAndBranding() throws {
        let app = XCUIApplication(); app.launch(); wait(6)
        ensureSignedOut(app)
        login(app, username: "admin")
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] 'BookOurSpace Admin Console'")).firstMatch.waitForExistence(timeout: 12))
        let branding = app.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'Login & Branding'")).firstMatch
        XCTAssertTrue(branding.waitForExistence(timeout: 8))
        branding.tap(); wait(2)
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] 'Login Screen & Branding'")).firstMatch.waitForExistence(timeout: 10))
        logoutToEntry(app)
    }

    func test04SuperAdminConsole() throws {
        let app = XCUIApplication(); app.launch(); wait(6)
        ensureSignedOut(app)
        login(app, username: "superadmin")
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] 'BookOurSpace Admin Console'")).firstMatch.waitForExistence(timeout: 12))
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'User Management'")).firstMatch.waitForExistence(timeout: 8))
        logoutToEntry(app)
    }

    func test05CustomerDiscoveryKeyboardOrientationAndProfile() throws {
        let app = XCUIApplication(); app.launch(); wait(6)
        ensureSignedOut(app)
        login(app, username: "customer")
        signedIn(app)
        let stay = app.switches.matching(NSPredicate(format: "label == 'Stay'")).firstMatch
        if stay.waitForExistence(timeout: 4) { stay.tap(); wait(2) }
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] 'Available stays'")).firstMatch.waitForExistence(timeout: 10))
        var search = app.searchFields.firstMatch
        if !search.waitForExistence(timeout: 4) { search = app.textFields.firstMatch }
        XCTAssertTrue(search.waitForExistence(timeout: 6), "Stay search field must be present")
        search.tap()
        XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: 6), "Keyboard must appear for search input")
        XCUIDevice.shared.orientation = .landscapeLeft; wait(2)
        XCTAssertGreaterThan(app.windows.firstMatch.frame.width, app.windows.firstMatch.frame.height)
        XCUIDevice.shared.orientation = .portrait; wait(2)
        button(app, "Profile").tap(); wait(1.5)
        let edit = app.buttons.matching(NSPredicate(format: "label == 'Edit Personal Profile'")).firstMatch
        XCTAssertTrue(edit.waitForExistence(timeout: 6))
        edit.tap(); wait(2)
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label == 'Save profile'")).firstMatch.waitForExistence(timeout: 10), "Profile edit form should open")
        let uploadHint = app.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] 'Storage setup required' OR label CONTAINS[c] 'choose from this device'")).firstMatch
        print("IOS_PROFILE_UPLOAD_HINT: \(uploadHint.exists)")
        // Return to entry without relying on logout from the edit modal.
        app.terminate(); app.launch(); wait(6)
        ensureSignedOut(app)
    }

    func test06DeepLinkCallbackKeepsAppUsable() throws {
        let app = XCUIApplication(); app.launch(); wait(6)
        ensureSignedOut(app)
        XCUIDevice.shared.system.open(URL(string: "com.bookourspace.app://auth/callback?code=invalid-qa")!)
        wait(3)
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        if springboard.buttons["Open"].waitForExistence(timeout: 2) { springboard.buttons["Open"].tap() }
        wait(3)
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label == 'Continue with Google'")).firstMatch.waitForExistence(timeout: 10), "App must stay usable after invalid OAuth callback")
    }
}
