import "./simhud.css";
import "./phone.css";
import { SimHud } from "./SimHud";
import { Joystick } from "./Mobile/Joystick";
import { ActionButton } from "./Mobile/ActionButton";
import { CompanySwitcher } from "./Panels/CompanySwitcher";
import { useAuth } from "./authContext";

export function PhoneFrame({ children }) {
  const { requestSignOut } = useAuth();
  return (
    <div className="phone-backdrop">
      <div className="phone">
        <div className="phone-notch">
          <div className="phone-speaker" />
        </div>

        <div className="phone-screen">
          {children}

          <SimHud />

          <div className="phone-company">
            <CompanySwitcher />
            <button
              type="button"
              className="phone-signout"
              title="Sign out of Paperclip"
              onClick={requestSignOut}
            >
              OUT
            </button>
          </div>

          <Joystick />
          <div className="hud-actions">
            <ActionButton label="RUN" keyLabel="shift" className="act-run" />
            <ActionButton label="JUMP" keyLabel=" " className="act-jump" />
          </div>
        </div>

        <div className="phone-home" />
      </div>
    </div>
  );
}
