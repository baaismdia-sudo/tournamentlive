import {usePlatformSettings} from "../../../contexts/PlatformSettingsContext";
import {contactDetails} from "./platformContact";
export function usePlatformContact(){
 return contactDetails(Object.entries(usePlatformSettings()).map(([key,value])=>({key,value})));
}
