use crate::bindings::*;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(u8)]
pub enum ErrorType {
    /// Thrown if the text measurement function is never provided to clay and you try using
    /// `Clay::text`
    TextMeasurementFunctionNotProvided =
        Clay_ErrorType_CLAY_ERROR_TYPE_TEXT_MEASUREMENT_FUNCTION_NOT_PROVIDED,
    ArenaCapacityExceeded = Clay_ErrorType_CLAY_ERROR_TYPE_ARENA_CAPACITY_EXCEEDED,
    ElementsCapacityExceeded = Clay_ErrorType_CLAY_ERROR_TYPE_ELEMENTS_CAPACITY_EXCEEDED,
    TextMeasurementCapacityExceeded =
        Clay_ErrorType_CLAY_ERROR_TYPE_TEXT_MEASUREMENT_CAPACITY_EXCEEDED,
    /// Thrown if you are trying to use an id that's already used by some other element
    DuplicateId = Clay_ErrorType_CLAY_ERROR_TYPE_DUPLICATE_ID,
    /// Floating container require a parent, the following error is thrown if the parent is not
    /// found
    FloatingContainerParentNotFound =
        Clay_ErrorType_CLAY_ERROR_TYPE_FLOATING_CONTAINER_PARENT_NOT_FOUND,
    /// A percentage size above 1 (percentages are 0..1)
    PercentageOver1 = Clay_ErrorType_CLAY_ERROR_TYPE_PERCENTAGE_OVER_1,
    InternalError = Clay_ErrorType_CLAY_ERROR_TYPE_INTERNAL_ERROR,
    /// More elements were opened than closed (or the other way round)
    UnbalancedOpenClose = Clay_ErrorType_CLAY_ERROR_TYPE_UNBALANCED_OPEN_CLOSE,
}

#[derive(Debug, Clone, Copy)]
pub struct Error<'a> {
    pub type_: ErrorType,
    pub text: &'a str,
}

impl From<Clay_ErrorData> for Error<'_> {
    fn from(value: Clay_ErrorData) -> Self {
        Self {
            type_: unsafe { core::mem::transmute::<u8, ErrorType>(value.errorType) },
            text: value.errorText.into(),
        }
    }
}
