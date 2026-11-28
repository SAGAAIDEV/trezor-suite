import { isCountrySubdivisionRequired } from '@suite-common/trading';

import { CountrySubdivisionSelect } from '../../../components/CountrySubdivisionSelect/CountrySubdivisionSelect';
import { useBuyFormActions } from '../hooks/useBuyFormActions';
import { useBuyFormValue } from '../hooks/useBuyFormValue';
import {
    selectBuyFormEffectiveCountry,
    selectBuyFormEffectiveCountrySubdivision,
} from '../state/buyFormSelectors';

export const BuyCountrySubdivisionField = () => {
    const country = useBuyFormValue(selectBuyFormEffectiveCountry);
    const subdivision = useBuyFormValue(selectBuyFormEffectiveCountrySubdivision);
    const { changeCountrySubdivision } = useBuyFormActions();

    if (!isCountrySubdivisionRequired(country)) {
        return null;
    }

    return (
        <CountrySubdivisionSelect
            country={country}
            value={subdivision}
            onChange={countrySubdivision => changeCountrySubdivision({ country, countrySubdivision })}
            label="TR_TRADING_COUNTRY_SUBDIVISION"
        />
    );
};
