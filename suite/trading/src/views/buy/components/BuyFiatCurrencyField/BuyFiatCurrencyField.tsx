import { buildTradingFiatOption } from '@suite-common/trading';

import { useBuyFiatCurrencyOptions } from './useBuyFiatCurrencyOptions';
import { CurrencyPicker } from '../../../../ui/currency-picker/CurrencyPicker';
import {
    mapCurrenciesToCurrencyPickerOptions,
    mapCurrencyToCurrencyPickerOption,
} from '../../../../ui/currency-picker/utils/currencyPickerMapper';
import { useBuyFormActions } from '../../hooks/useBuyFormActions';
import { useBuyFormValue } from '../../hooks/useBuyFormValue';
import { selectBuyFormEffectiveFiatCurrency } from '../../state/buyFormSelectors';

export const BuyFiatCurrencyField = () => {
    const fiatCurrency = useBuyFormValue(selectBuyFormEffectiveFiatCurrency);
    const fiatCurrencies = useBuyFiatCurrencyOptions();
    const { changeFiatCurrency } = useBuyFormActions();

    const fiatOptions = fiatCurrencies.map(buildTradingFiatOption);

    return (
        <CurrencyPicker
            value={mapCurrencyToCurrencyPickerOption(buildTradingFiatOption(fiatCurrency))}
            options={mapCurrenciesToCurrencyPickerOptions(fiatOptions)}
            onSelect={option => {
                const nextOption = fiatOptions.find(({ value }) => value === option.value);

                if (nextOption) {
                    changeFiatCurrency(nextOption.value);
                }
            }}
        />
    );
};
