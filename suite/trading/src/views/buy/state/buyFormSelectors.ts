import { type DebugRootState, selectIsDebugModeActive } from '@suite/debug';
import { type DeviceRootState, selectSelectedDevice } from '@suite-common/device';
import {
    type NetworksRootState,
    selectNetworkConfigs,
    selectSupportedNetworkSymbols,
} from '@suite-common/networks';
import {
    TRADING_DEFAULT_CRYPTO_CURRENCY,
    type TradingAmountError,
    type TradingBuyFormProps,
    type TradingRootState,
    buildTradingFiatOption,
    createAssetOption,
    cryptoIdToNetworkSymbol,
    getBaseCurrencyAmountFromCrypto,
    getCryptoAmountFromBaseCurrency,
    getCryptoId,
    getDefaultCountry,
    getDefaultCountrySubdivision,
    getNetworkDecimalsWithFallback,
    getSupportedFiatCurrencyWithFallback,
    isCountrySubdivisionEmpty,
    mapFiatCurrencyCodeToBaseCurrencyCode,
    mapTestnetSymbol,
    selectTradingBuyAmountLimits,
    selectTradingBuyInfo,
    selectTradingCoins,
    selectTradingInfo,
    selectTradingSelectedPaymentMethodByType,
    selectTradingSelectedQuoteByFormValues,
    toTradingCountryCode,
} from '@suite-common/trading';
import { getNetwork } from '@suite-common/wallet-config';
import {
    type AccountsRootState,
    type FiatRatesRootState,
    type WalletSettingsRootState,
    selectAccounts,
    selectBaseCurrency,
    selectCurrentFiatRates,
    selectIsBaseCurrencyInSats,
} from '@suite-common/wallet-core';
import { type TickerId } from '@suite-common/wallet-types';
import {
    filterReceiveAccounts,
    getDecimalsForBaseCurrency,
    getFiatRateKey,
} from '@suite-common/wallet-utils';
import { createWeakMapSelector, returnStableArrayIfEmpty } from '@trezor/redux-utils';

import { type BuyFormValidationContext, buyFormSchema } from './buyFormSchema';
import { type TradingBuyFormRootState } from './buyFormSlice';
import { validateFormSchema } from './validateFormSchema';

export type BuyFormSelectorState = TradingBuyFormRootState &
    TradingRootState &
    AccountsRootState &
    DeviceRootState &
    DebugRootState &
    NetworksRootState &
    WalletSettingsRootState &
    FiatRatesRootState;

const createMemoizedSelector = createWeakMapSelector.withTypes<BuyFormSelectorState>();

export const selectBuyFormIsOpen = (state: TradingBuyFormRootState) => state.tradingBuyForm.isOpen;

export const selectBuyFormIsFetchingQuotes = (state: TradingBuyFormRootState) =>
    state.tradingBuyForm.isFetchingQuotes;

export const selectBuyFormAmountInCrypto = (state: TradingBuyFormRootState) =>
    state.tradingBuyForm.amountInput !== 'fiat';

export const selectBuyFormEffectiveCryptoId = (state: TradingBuyFormRootState) =>
    state.tradingBuyForm.cryptoId ?? getCryptoId(TRADING_DEFAULT_CRYPTO_CURRENCY);

export const selectBuyFormEffectiveFiatCurrency = (state: BuyFormSelectorState) =>
    state.tradingBuyForm.fiatCurrency ??
    getSupportedFiatCurrencyWithFallback(selectBaseCurrency(state));

export const selectBuyFormEffectiveCountry = (state: BuyFormSelectorState) => {
    if (state.tradingBuyForm.country) {
        return state.tradingBuyForm.country;
    }

    return getDefaultCountry(toTradingCountryCode(selectTradingBuyInfo(state)?.buyInfo.country))
        .value;
};

export const selectBuyFormEffectiveCountrySubdivision = (state: BuyFormSelectorState) =>
    state.tradingBuyForm.country
        ? state.tradingBuyForm.countrySubdivision
        : selectTradingBuyInfo(state)?.buyInfo.subdivision;

export const selectBuyFormEffectivePaymentMethod = (state: BuyFormSelectorState) =>
    selectTradingSelectedPaymentMethodByType(state, 'buy', state.tradingBuyForm.paymentMethod)
        ?.value;

export const selectBuyFormEffectiveQuote = (state: BuyFormSelectorState) =>
    selectTradingSelectedQuoteByFormValues(state, 'buy', {
        paymentMethod: selectBuyFormEffectivePaymentMethod(state),
    });

export const selectBuyFormAsset = createMemoizedSelector(
    [
        selectBuyFormEffectiveCryptoId,
        selectTradingCoins,
        state => selectTradingInfo(state).platforms,
        selectNetworkConfigs,
    ],
    (cryptoId, coins, platforms, networkConfigs) => {
        const coinInfo = coins?.[cryptoId];

        if (!coinInfo) {
            return undefined;
        }

        return (
            createAssetOption({
                cryptoId,
                coinInfo,
                platformInfo: platforms?.[cryptoId],
                networkConfigs,
            }) ?? undefined
        );
    },
);

// TEMPORARY(POC): copy of selectReceiveAccountsByNetworkSymbol from packages/suite, which
// @suite/trading cannot import. Debug mode comes from desktop-only @suite/debug, so this is the one
// import that blocks moving the state to suite-common. Merge both selectors into one shared selector
// (debug mode injected per platform) when the state moves.
export const selectBuyFormReceiveAccounts = createMemoizedSelector(
    [
        selectAccounts,
        selectSupportedNetworkSymbols,
        state => selectSelectedDevice(state)?.state?.staticSessionId,
        selectIsDebugModeActive,
        state => cryptoIdToNetworkSymbol(selectBuyFormEffectiveCryptoId(state)),
    ],
    (accounts, supportedNetworks, deviceState, isDebug, symbol) =>
        returnStableArrayIfEmpty(
            filterReceiveAccounts({ accounts, supportedNetworks, deviceState, symbol, isDebug }),
        ),
);

export const selectBuyFormEffectiveReceiveAccountKey = (state: BuyFormSelectorState) => {
    const receiveAccounts = selectBuyFormReceiveAccounts(state);
    const { receiveAccountKey } = state.tradingBuyForm;

    return receiveAccounts.some(({ key }) => key === receiveAccountKey)
        ? receiveAccountKey
        : receiveAccounts[0]?.key;
};

export const selectBuyFormBaseCurrencyRateTicker = createMemoizedSelector(
    [selectBuyFormAsset],
    (asset): TickerId | undefined =>
        asset
            ? {
                  symbol: mapTestnetSymbol(asset.networkSymbol),
                  tokenAddress: asset.isNativeToken ? undefined : asset.contractAddress,
              }
            : undefined,
);

const selectBuyFormBaseCurrencyConversion = createMemoizedSelector(
    [
        selectBuyFormAsset,
        selectBuyFormBaseCurrencyRateTicker,
        selectBaseCurrency,
        selectIsBaseCurrencyInSats,
        selectCurrentFiatRates,
    ],
    (asset, ticker, baseCurrency, isBaseCurrencyInSats, currentFiatRates) =>
        asset && ticker
            ? {
                  rate: currentFiatRates?.[
                      getFiatRateKey(ticker.symbol, baseCurrency, ticker.tokenAddress)
                  ]?.rate,
                  symbol: asset.networkSymbol,
                  baseCurrency,
                  decimals: getNetworkDecimalsWithFallback(asset.networkSymbol),
                  isAmountInSats: false,
                  isBaseCurrencyInSats,
              }
            : undefined,
);

export const selectBuyFormAmount = createMemoizedSelector(
    [
        state => state.tradingBuyForm.amount,
        state => state.tradingBuyForm.amountInput,
        selectBuyFormBaseCurrencyConversion,
    ],
    (amount, amountInput, conversion) => {
        if (amountInput !== 'baseCurrency') {
            return amount;
        }

        return conversion
            ? (getCryptoAmountFromBaseCurrency({ baseCurrencyAmount: amount, ...conversion }) ?? '')
            : '';
    },
);

export const selectBuyFormFiatAmount = (state: BuyFormSelectorState) =>
    selectBuyFormAmountInCrypto(state)
        ? (selectBuyFormEffectiveQuote(state)?.fiatStringAmount ?? '')
        : selectBuyFormAmount(state);

export const selectBuyFormCryptoAmount = (state: BuyFormSelectorState) =>
    selectBuyFormAmountInCrypto(state)
        ? selectBuyFormAmount(state)
        : (selectBuyFormEffectiveQuote(state)?.receiveStringAmount ?? '');

export const selectBuyFormIsAmountLoading = (
    state: BuyFormSelectorState,
    side: 'fiat' | 'crypto',
) =>
    state.tradingBuyForm.isFetchingQuotes &&
    selectBuyFormAmountInCrypto(state) !== (side === 'crypto') &&
    selectBuyFormAmount(state) !== '';

export const selectBuyFormBaseCurrencyAmount = createMemoizedSelector(
    [
        state => state.tradingBuyForm.amount,
        state => state.tradingBuyForm.amountInput,
        selectBuyFormCryptoAmount,
        selectBuyFormBaseCurrencyConversion,
    ],
    (amount, amountInput, cryptoAmount, conversion) => {
        if (amountInput === 'baseCurrency') {
            return amount;
        }

        return conversion
            ? (getBaseCurrencyAmountFromCrypto({ cryptoAmount, ...conversion }) ?? '')
            : '';
    },
);

export const selectBuyFormValidationContext = createMemoizedSelector(
    [
        selectBuyFormAmountInCrypto,
        selectTradingBuyAmountLimits,
        selectBuyFormEffectiveFiatCurrency,
        state => selectBuyFormAsset(state)?.networkSymbol,
    ],
    (amountInCrypto, amountLimits, fiatCurrency, networkSymbol): BuyFormValidationContext => ({
        amountInCrypto,
        amountLimits,
        fiatDecimals: getDecimalsForBaseCurrency({
            code: mapFiatCurrencyCodeToBaseCurrencyCode(fiatCurrency) ?? '',
            isInSats: false,
        }),
        fiatCurrencyLabel: fiatCurrency.toUpperCase(),
        cryptoDecimals: getNetworkDecimalsWithFallback(networkSymbol),
    }),
);

export const selectBuyFormValidation = createMemoizedSelector(
    [selectBuyFormAmount, selectBuyFormValidationContext],
    (amount, context) => validateFormSchema(buyFormSchema, { amount }, context),
);

export const selectBuyFormAmountError = (
    state: BuyFormSelectorState,
): TradingAmountError | undefined => selectBuyFormValidation(state).errors.amount;

const selectBuyFormIsQuotesRequestAllowed = (state: BuyFormSelectorState) =>
    state.tradingBuyForm.isOpen &&
    parseFloat(selectBuyFormAmount(state)) > 0 &&
    !selectBuyFormAmountError(state) &&
    !!selectBuyFormAsset(state) &&
    !isCountrySubdivisionEmpty(
        selectBuyFormEffectiveCountry(state),
        selectBuyFormEffectiveCountrySubdivision(state),
    );

export const selectBuyFormQuotesRequestKey = (state: BuyFormSelectorState) => {
    if (!selectBuyFormIsQuotesRequestAllowed(state)) {
        return undefined;
    }

    return [
        selectBuyFormAmount(state),
        selectBuyFormAmountInCrypto(state),
        selectBuyFormEffectiveFiatCurrency(state),
        selectBuyFormEffectiveCryptoId(state),
        selectBuyFormEffectiveCountry(state),
        selectBuyFormEffectiveCountrySubdivision(state),
    ].join('|');
};

export const selectBuyFormQuotesRequest = (state: BuyFormSelectorState) => {
    const asset = selectBuyFormAsset(state);

    if (!asset || !selectBuyFormIsQuotesRequestAllowed(state)) {
        return undefined;
    }

    const country = selectBuyFormEffectiveCountry(state);
    const formValues: TradingBuyFormProps = {
        fiatInput: selectBuyFormFiatAmount(state) || undefined,
        cryptoInput: selectBuyFormCryptoAmount(state) || undefined,
        amountInCrypto: selectBuyFormAmountInCrypto(state),
        currencySelect: buildTradingFiatOption(selectBuyFormEffectiveFiatCurrency(state)),
        cryptoSelect: asset,
        countrySelect: getDefaultCountry(country),
        countrySubdivisionSelect: getDefaultCountrySubdivision(
            selectBuyFormEffectiveCountrySubdivision(state),
            country,
        ),
    };

    return { formValues, network: getNetwork(asset.networkSymbol), shouldSendInSats: false };
};

export const selectBuyFormIsSubmittable = (state: BuyFormSelectorState) =>
    selectBuyFormIsQuotesRequestAllowed(state) &&
    !state.tradingBuyForm.isFetchingQuotes &&
    !!selectBuyFormEffectiveReceiveAccountKey(state) &&
    !!selectBuyFormEffectiveQuote(state);
