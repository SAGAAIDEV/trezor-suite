import { tradingBuyActions } from '@suite-common/trading';
import { createThunk } from '@trezor/redux-utils';

import {
    type BuyFormSelectorState,
    selectBuyFormEffectiveQuote,
    selectBuyFormEffectiveReceiveAccountKey,
    selectBuyFormIsSubmittable,
} from './buyFormSelectors';

const actionPrefix = '@suite/trading/buyForm';

export type SubmitBuyFormThunkState = BuyFormSelectorState;

export const submitBuyFormThunk = createThunk<void, void, { state: SubmitBuyFormThunkState }>(
    `${actionPrefix}/submit`,
    (_, { dispatch, getState }) => {
        if (!selectBuyFormIsSubmittable(getState())) {
            return;
        }

        dispatch(tradingBuyActions.saveSelectedQuote(selectBuyFormEffectiveQuote(getState())));
        dispatch(
            tradingBuyActions.setReceiveAccountKey(
                selectBuyFormEffectiveReceiveAccountKey(getState()),
            ),
        );
    },
);
